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

// ================= Cars =================

// get all cars
app.get("/cars", async (req, res) => {
  const cars = await carsCollection.find().sort({ created_at: -1 }).toArray();
  res.send(cars);
});

// get one car by id
app.get("/cars/:id", async (req, res) => {
  const id = req.params.id;
  if (!ObjectId.isValid(id)) {
    return res.status(404).send({ message: "Car not found" });
  }

  const car = await carsCollection.findOne({ _id: new ObjectId(id) });
  if (!car) {
    return res.status(404).send({ message: "Car not found" });
  }
  res.send(car);
});

// add a new car
app.post("/cars", async (req, res) => {
  const car = req.body;

  const newCar = {
    car_name: car.car_name,
    daily_price: Number(car.daily_price),
    car_type: car.car_type,
    image_url: car.image_url,
    seat_capacity: Number(car.seat_capacity),
    pickup_location: car.pickup_location,
    description: car.description,
    availability: car.availability || "Available",
    booking_count: 0,
    owner_email: car.owner_email,
    owner_name: car.owner_name,
    created_at: new Date(),
  };

  const result = await carsCollection.insertOne(newCar);
  res.send(result);
});

app.listen(port, () => {
  console.log(`DriveFleet server is running on port ${port}`);
});
