import "dotenv/config";
import express from "express";
import http from "http";
import cors from "cors";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { Server } from "socket.io";

const { Schema, model } = mongoose;
const ref = (m) => ({ type: Schema.Types.ObjectId, ref: m });
const User = model(
  "User",
  new Schema({
    name: String,
    email: { type: String, unique: true },
    password: String,
  }),
);
const Board = model(
  "Board",
  new Schema(
    { title: String, owner: ref("User"), members: [ref("User")] },
    { timestamps: true },
  ),
);
const List = model(
  "List",
  new Schema({
    board: ref("Board"),
    title: String,
    order: { type: Number, default: 0 },
  }),
);
const Card = model(
  "Card",
  new Schema({
    board: ref("Board"),
    list: ref("List"),
    title: String,
    description: { type: String, default: "" },
    order: { type: Number, default: 0 },
    due: Date,
    start: Date,
    labels: [String],
    assignees: [ref("User")],
  }),
);
const Log = model(
  "Log",
  new Schema(
    { board: ref("Board"), user: ref("User"), text: String },
    { timestamps: true },
  ),
);

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: process.env.CLIENT_URL } });
app.use(cors({ origin: process.env.CLIENT_URL }), express.json());

const wrap = (fn) => (req, res) =>
  fn(req, res).catch((e) =>
    res.status(e.status || 500).json({ message: e.message }),
  );
const fail = (status, message) => Object.assign(new Error(message), { status });
const sign = (u) => ({
  token: jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: "7d" }),
  user: { id: u._id, name: u.name, email: u.email },
});

const auth = (req, res, next) => {
  try {
    req.uid = jwt.verify(
      (req.headers.authorization || "").replace("Bearer ", ""),
      process.env.JWT_SECRET,
    ).id;
    next();
  } catch {
    res.status(401).json({ message: "Please log in again" });
  }
};
const access = async (boardId, uid) => {
  const b = await Board.findOne({ _id: boardId, members: uid });
  if (!b) throw fail(403, "You are not a member of this board");
  return b;
};
const changed = async (board, uid, text) => {
  if (text) await Log.create({ board, user: uid, text });
  io.to(String(board)).emit("board:changed");
};

app.post(
  "/api/auth/signup",
  wrap(async (req, res) => {
    const { name, email, password } = req.body;
    if (!name || !email || (password || "").length < 6)
      throw fail(400, "Enter name, email and a password of 6+ characters");
    if (await User.findOne({ email }))
      throw fail(409, "This email is already registered");
    res.json(
      sign(
        await User.create({
          name,
          email,
          password: await bcrypt.hash(password, 10),
        }),
      ),
    );
  }),
);
app.post(
  "/api/auth/login",
  wrap(async (req, res) => {
    const u = await User.findOne({ email: req.body.email });
    if (!u || !(await bcrypt.compare(req.body.password || "", u.password)))
      throw fail(401, "Email or password is wrong");
    res.json(sign(u));
  }),
);
app.get(
  "/api/auth/me",
  auth,
  wrap(async (req, res) => res.json(sign(await User.findById(req.uid)).user)),
);

app.get(
  "/api/boards",
  auth,
  wrap(async (req, res) =>
    res.json(await Board.find({ members: req.uid }).sort("-updatedAt")),
  ),
);
app.post(
  "/api/boards",
  auth,
  wrap(async (req, res) => {
    const b = await Board.create({
      title: req.body.title,
      owner: req.uid,
      members: [req.uid],
    });
    await List.insertMany(
      ["To do", "In progress", "Done"].map((title, order) => ({
        board: b._id,
        title,
        order,
      })),
    );
    await changed(b._id, req.uid, "created this board");
    res.json(b);
  }),
);
app.get(
  "/api/boards/:id",
  auth,
  wrap(async (req, res) => {
    const board = await (
      await access(req.params.id, req.uid)
    ).populate("members", "name email");
    const [lists, cards, logs] = await Promise.all([
      List.find({ board: board._id }).sort("order"),
      Card.find({ board: board._id }).sort("order"),
      Log.find({ board: board._id })
        .sort("-createdAt")
        .limit(40)
        .populate("user", "name"),
    ]);
    res.json({ board, lists, cards, logs });
  }),
);
app.post(
  "/api/boards/:id/invite",
  auth,
  wrap(async (req, res) => {
    const b = await access(req.params.id, req.uid);
    const u = await User.findOne({ email: req.body.email });
    if (!u)
      throw fail(
        404,
        "No account found with that email. Ask them to sign up first.",
      );
    await Board.updateOne({ _id: b._id }, { $addToSet: { members: u._id } });
    await changed(b._id, req.uid, `invited ${u.name}`);
    res.json({ ok: true });
  }),
);

app.post(
  "/api/lists",
  auth,
  wrap(async (req, res) => {
    await access(req.body.board, req.uid);
    const l = await List.create({
      board: req.body.board,
      title: req.body.title,
      order: await List.countDocuments({ board: req.body.board }),
    });
    await changed(l.board, req.uid, `added list "${l.title}"`);
    res.json(l);
  }),
);
app.post(
  "/api/cards",
  auth,
  wrap(async (req, res) => {
    await access(req.body.board, req.uid);
    const c = await Card.create({
      board: req.body.board,
      list: req.body.list,
      title: req.body.title,
      order: await Card.countDocuments({ list: req.body.list }),
    });
    await changed(c.board, req.uid, `added card "${c.title}"`);
    res.json(c);
  }),
);
app.put(
  "/api/cards/:id",
  auth,
  wrap(async (req, res) => {
    const c = await Card.findById(req.params.id);
    if (!c) throw fail(404, "Card not found");
    await access(c.board, req.uid);
    const { index, ...fields } = req.body;
    const from = String(c.list);
    Object.assign(c, fields);
    await c.save();
    if (index !== undefined) {
      // re-number target list
      const siblings = (
        await Card.find({ list: c.list, _id: { $ne: c._id } }).sort("order")
      ).map((x) => x._id);
      siblings.splice(index, 0, c._id);
      await Promise.all(
        siblings.map((id, order) => Card.updateOne({ _id: id }, { order })),
      );
      if (from !== String(c.list)) {
        const l = await List.findById(c.list);
        return (
          changed(c.board, req.uid, `moved "${c.title}" to ${l.title}`),
          res.json(c)
        );
      }
    }
    await changed(
      c.board,
      req.uid,
      index === undefined ? `updated "${c.title}"` : null,
    );
    res.json(c);
  }),
);
app.delete(
  "/api/cards/:id",
  auth,
  wrap(async (req, res) => {
    const c = await Card.findById(req.params.id);
    if (c) {
      await access(c.board, req.uid);
      await c.deleteOne();
      await changed(c.board, req.uid, `deleted card "${c.title}"`);
    }
    res.json({ ok: true });
  }),
);

io.on("connection", (s) => s.on("join", (id) => s.join(String(id))));
mongoose
  .connect(process.env.MONGO_URI)
  .then(() =>
    server.listen(process.env.PORT || 5000, () =>
      console.log("API running on port", process.env.PORT || 5000),
    ),
  );
