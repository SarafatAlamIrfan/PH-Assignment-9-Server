const express = require("express");
const cors = require("cors");
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
require("dotenv").config();

const app = express();
const port = process.env.PORT || 5000;

// middleware
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  })
);
app.use(express.json());

// MongoDB connection
const client = new MongoClient(process.env.MONGODB_URI, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

const db = client.db(process.env.DB_NAME || "drivefleet");
const carsCollection = db.collection("cars");

// make sure MongoDB is connected before every request
// (if an old connection was closed, this opens a new one)
app.use(async (req, res, next) => {
  try {
    await client.connect();
    next();
  } catch (error) {
    res.status(500).send({ message: "Database connection failed" });
  }
});

app.get("/", (req, res) => {
  res.send("DriveFleet server is running");
});

app.listen(port, () => {
  console.log(`DriveFleet server is running on port ${port}`);
});
