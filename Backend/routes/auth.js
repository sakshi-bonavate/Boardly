const r = require("express").Router();
const { register, login } = require("../controllers/authController");
const auth = require("../middleware/auth");
r.post("/register", register);
r.post("/login", login);
r.get("/me", auth, (req, res) => res.json(req.user));
module.exports = r;
