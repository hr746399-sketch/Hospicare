import {app,initialize} from "./app.js";
import path from "node:path";
import express from "express";
const port=Number(process.env.PORT||5000), prod=process.env.NODE_ENV==="production";
await initialize();
app.use("/provider", express.static("ProviderDashboard/dist"));
app.get(["/provider", "/provider/{*path}"], (req,res) =>
  res.sendFile(path.resolve("ProviderDashboard/dist/index.html")));
app.use("/admin", express.static("AdminDashboard/dist"));
app.get(["/admin", "/admin/{*path}"], (req, res) =>
  res.sendFile(path.resolve("AdminDashboard/dist/index.html")),
);
app.use(express.static("Client-Side/dist"));
app.get("/{*path}", (req, res) =>
  res.sendFile(path.resolve("Client-Side/dist/index.html")),
);
app.listen(port, prod ? "0.0.0.0" : "127.0.0.1", () =>
  console.log("HospiCare http://127.0.0.1:" + port),
);
