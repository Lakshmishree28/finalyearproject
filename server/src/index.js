import "dotenv/config";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { db } from "./db.js";
import { auth, allow } from "./middleware.js";

const app = express();
const PORT = process.env.PORT || 5000;
const SECRET = process.env.JWT_SECRET || "dev-only-change-this-secret";
const here = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.join(here, "../uploads");
fs.mkdirSync(uploadDir,{recursive:true});
const storage = multer.diskStorage({
 destination: (_,__,cb)=>cb(null,uploadDir),
 filename: (_,file,cb)=>cb(null,Date.now()+"-"+Math.random().toString(36).slice(2)+path.extname(file.originalname).toLowerCase())
});
const upload = multer({storage, limits:{fileSize:5*1024*1024}, fileFilter:(_,file,cb)=>cb(null,/^image\/(jpeg|png|webp)$/.test(file.mimetype))});
app.use(cors({origin:true}));
app.use(express.json({limit:"1mb"}));
app.use("/uploads",express.static(uploadDir));

const safeUser = u => ({id:u.id,name:u.name,email:u.email,role:u.role});
const makeToken = u => jwt.sign(safeUser(u),SECRET,{expiresIn:"12h"});

app.get("/api/health",(_,res)=>res.json({ok:true,app:"CivicFix API"}));

app.post("/api/auth/register", async (req,res)=>{
 try {
  const {name,email,password}=req.body;
  if(!name?.trim() || !email?.trim() || !password || password.length<8) return res.status(400).json({message:"Enter your name, email and a password of at least 8 characters."});
  const exists=db.prepare("SELECT id FROM users WHERE email=?").get(email.toLowerCase());
  if(exists) return res.status(409).json({message:"Email already registered."});
  const result=db.prepare("INSERT INTO users(name,email,password,role) VALUES(?,?,?,'citizen')").run(name.trim(),email.toLowerCase(),await bcrypt.hash(password,10));
  const user=db.prepare("SELECT * FROM users WHERE id=?").get(result.lastInsertRowid);
  res.status(201).json({token:makeToken(user),user:safeUser(user)});
 } catch(e){res.status(500).json({message:"Could not register user."});}
});
app.post("/api/auth/login",async(req,res)=>{
 const {email,password}=req.body;
 const user=db.prepare("SELECT * FROM users WHERE email=?").get((email||"").toLowerCase());
 if(!user || !(await bcrypt.compare(password||"",user.password))) return res.status(401).json({message:"Incorrect email or password."});
 res.json({token:makeToken(user),user:safeUser(user)});
});
app.get("/api/auth/me",auth,(req,res)=>res.json({user:req.user}));

app.post("/api/complaints",auth,allow("citizen"),upload.single("photo"),(req,res)=>{
 const {category,title,description,address,latitude,longitude}=req.body;
 if(!category || !title?.trim() || !description?.trim() || !address?.trim()) return res.status(400).json({message:"Please complete all required complaint fields."});
 const year=new Date().getFullYear();
 const result=db.prepare(`INSERT INTO complaints(complaint_code,citizen_id,category,title,description,address,latitude,longitude,photo)
 VALUES(?,?,?,?,?,?,?,?,?)`).run("CFX-"+year+"-"+Date.now().toString().slice(-6),req.user.id,category,title.trim(),description.trim(),address.trim(),latitude||null,longitude||null,req.file?"/uploads/"+req.file.filename:null);
 const complaint=db.prepare("SELECT * FROM complaints WHERE id=?").get(result.lastInsertRowid);
 db.prepare("INSERT INTO updates(complaint_id,user_id,status,note) VALUES(?,?,?,?)").run(complaint.id,req.user.id,"Submitted","Complaint submitted by citizen.");
 res.status(201).json({complaint});
});

app.get("/api/complaints",auth,(req,res)=>{
 let rows;
 if(req.user.role==="citizen") rows=db.prepare(`SELECT c.*,u.name AS citizen_name,s.name AS staff_name FROM complaints c JOIN users u ON u.id=c.citizen_id LEFT JOIN users s ON s.id=c.assigned_staff_id WHERE c.citizen_id=? ORDER BY c.id DESC`).all(req.user.id);
 else if(req.user.role==="staff") rows=db.prepare(`SELECT c.*,u.name AS citizen_name,s.name AS staff_name FROM complaints c JOIN users u ON u.id=c.citizen_id LEFT JOIN users s ON s.id=c.assigned_staff_id WHERE c.assigned_staff_id=? ORDER BY c.id DESC`).all(req.user.id);
 else rows=db.prepare(`SELECT c.*,u.name AS citizen_name,s.name AS staff_name FROM complaints c JOIN users u ON u.id=c.citizen_id LEFT JOIN users s ON s.id=c.assigned_staff_id ORDER BY c.id DESC`).all();
 res.json({complaints:rows});
});
app.get("/api/staff",auth,allow("admin"),(req,res)=>res.json({staff:db.prepare("SELECT id,name,email FROM users WHERE role='staff' ORDER BY name").all()}));

app.patch("/api/complaints/:id/review",auth,allow("admin"),(req,res)=>{
 const {decision,reason,staffId,priority}=req.body;
 const c=db.prepare("SELECT * FROM complaints WHERE id=?").get(req.params.id);
 if(!c) return res.status(404).json({message:"Complaint not found."});
 if(decision==="reject"){
  if(!reason?.trim()) return res.status(400).json({message:"A rejection reason is required."});
  db.prepare("UPDATE complaints SET status='Rejected',rejection_reason=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(reason.trim(),c.id);
  db.prepare("INSERT INTO updates(complaint_id,user_id,status,note) VALUES(?,?,?,?)").run(c.id,req.user.id,"Rejected",reason.trim());
 } else if(decision==="approve"){
  const staff=db.prepare("SELECT id FROM users WHERE id=? AND role='staff'").get(Number(staffId));
  if(!staff) return res.status(400).json({message:"Choose a valid staff member."});
  db.prepare("UPDATE complaints SET status='Assigned',assigned_staff_id=?,priority=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(staff.id,priority||"Normal",c.id);
  db.prepare("INSERT INTO updates(complaint_id,user_id,status,note) VALUES(?,?,?,?)").run(c.id,req.user.id,"Assigned","Approved and assigned to staff.");
 } else return res.status(400).json({message:"Invalid decision."});
 res.json({message:"Complaint updated."});
});
app.patch("/api/complaints/:id/progress",auth,allow("staff"),upload.single("photo"),(req,res)=>{
 const c=db.prepare("SELECT * FROM complaints WHERE id=? AND assigned_staff_id=?").get(req.params.id,req.user.id);
 if(!c) return res.status(404).json({message:"Assigned complaint not found."});
 const {status,note}=req.body;
 if(!["In Progress","Resolved"].includes(status)) return res.status(400).json({message:"Invalid progress status."});
 db.prepare("UPDATE complaints SET status=?,resolution_note=?,resolution_photo=COALESCE(?,resolution_photo),updated_at=CURRENT_TIMESTAMP WHERE id=?").run(status,note||"",req.file?"/uploads/"+req.file.filename:null,c.id);
 db.prepare("INSERT INTO updates(complaint_id,user_id,status,note) VALUES(?,?,?,?)").run(c.id,req.user.id,status,note||"Staff updated progress.");
 res.json({message:"Progress updated."});
});
app.patch("/api/complaints/:id/verify",auth,allow("admin"),(req,res)=>{
 const c=db.prepare("SELECT * FROM complaints WHERE id=? AND status='Resolved'").get(req.params.id);
 if(!c) return res.status(404).json({message:"Resolved complaint not found."});
 db.prepare("UPDATE complaints SET status='Verified',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(c.id);
 db.prepare("INSERT INTO updates(complaint_id,user_id,status,note) VALUES(?,?,?,?)").run(c.id,req.user.id,"Verified","Admin verified the resolution.");
 res.json({message:"Resolution verified."});
});
app.post("/api/complaints/:id/feedback",auth,allow("citizen"),(req,res)=>{
 const c=db.prepare("SELECT id FROM complaints WHERE id=? AND citizen_id=? AND status='Verified'").get(req.params.id,req.user.id);
 if(!c) return res.status(400).json({message:"Feedback is available after admin verification."});
 const {rating,comment}=req.body;
 if(!Number.isInteger(Number(rating)) || rating<1 || rating>5) return res.status(400).json({message:"Rating must be between 1 and 5."});
 try{db.prepare("INSERT INTO feedback(complaint_id,citizen_id,rating,comment) VALUES(?,?,?,?)").run(c.id,req.user.id,Number(rating),comment||"");res.status(201).json({message:"Thank you for your feedback."});}
 catch{return res.status(409).json({message:"Feedback already submitted."});}
});
app.get("/api/dashboard",auth,(req,res)=>{
 const complaints=req.user.role==="citizen"
  ? db.prepare("SELECT status,COUNT(*) AS count FROM complaints WHERE citizen_id=? GROUP BY status").all(req.user.id)
  : req.user.role==="staff"
  ? db.prepare("SELECT status,COUNT(*) AS count FROM complaints WHERE assigned_staff_id=? GROUP BY status").all(req.user.id)
  : db.prepare("SELECT status,COUNT(*) AS count FROM complaints GROUP BY status").all();
 const total=complaints.reduce((a,x)=>a+x.count,0);
 res.json({total,byStatus:complaints});
});
app.use((err,req,res,next)=>{console.error(err);res.status(500).json({message:err.message||"Server error."});});
app.listen(PORT,()=>console.log(`CivicFix API running at http://localhost:${PORT}`));
