import jwt from "jsonwebtoken";
export function auth(req,res,next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i,"");
  if (!token) return res.status(401).json({message:"Please log in."});
  try { req.user = jwt.verify(token, process.env.JWT_SECRET || "dev-only-change-this-secret"); next(); }
  catch { return res.status(401).json({message:"Session expired. Please log in again."}); }
}
export function allow(...roles) {
  return (req,res,next) => roles.includes(req.user.role) ? next() : res.status(403).json({message:"You do not have permission for this action."});
}
