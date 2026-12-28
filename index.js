const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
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
app.use(cookieParser());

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
const bookingsCollection = db.collection("bookings");
const usersCollection = db.collection("user");
const sessionsCollection = db.collection("session");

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

// cookie options for the JWT token
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

// verify JWT token from the httpOnly cookie
const verifyToken = (req, res, next) => {
  const token = req.cookies?.token;
  if (!token) {
    return res.status(401).send({ message: "Unauthorized access" });
  }

  jwt.verify(token, process.env.JWT_SECRET, (error, decoded) => {
    if (error) {
      return res.status(401).send({ message: "Unauthorized access" });
    }
    req.user = decoded;
    next();
  });
};

app.get("/", (req, res) => {
  res.send("DriveFleet server is running");
});

// ================= JWT =================

// create a JWT token for the logged in user and store it in an httpOnly cookie
app.post("/jwt", async (req, res) => {
  // BetterAuth session cookie (name is different on https)
  const sessionCookie =
    req.cookies["__Secure-better-auth.session_token"] ||
    req.cookies["better-auth.session_token"];

  if (!sessionCookie) {
    return res.status(401).send({ message: "Please login first" });
  }

  // cookie value looks like "token.signature"
  const sessionToken = sessionCookie.split(".")[0];
  const session = await sessionsCollection.findOne({ token: sessionToken });

  if (!session || new Date(session.expiresAt) < new Date()) {
    return res.status(401).send({ message: "Session expired, please login again" });
  }

  const user = await usersCollection.findOne({ _id: new ObjectId(session.userId) });
  if (!user) {
    return res.status(401).send({ message: "User not found" });
  }

  const token = jwt.sign(
    { email: user.email, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );

  res.cookie("token", token, cookieOptions).send({ success: true });
});

// remove the token cookie on logout
app.post("/logout", (req, res) => {
  res.clearCookie("token", { ...cookieOptions, maxAge: 0 }).send({ success: true });
});

// ================= Cars =================

// get all cars (search by name + filter by type)
app.get("/cars", async (req, res) => {
  const { search, type, availability, limit } = req.query;
  const query = {};

  if (search) {
    query.car_name = { $regex: search, $options: "i" };
  }
  if (type && type !== "All") {
    query.car_type = type;
  }
  if (availability) {
    query.availability = availability;
  }

  let cursor = carsCollection.find(query).sort({ created_at: -1 });
  if (limit) {
    cursor = cursor.limit(parseInt(limit));
  }

  const cars = await cursor.toArray();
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

// add a new car (private)
app.post("/cars", verifyToken, async (req, res) => {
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
    owner_email: req.user.email,
    owner_name: req.user.name,
    created_at: new Date(),
  };

  const result = await carsCollection.insertOne(newCar);
  res.send(result);
});

// cars added by the logged in user (private)
app.get("/my-cars", verifyToken, async (req, res) => {
  const cars = await carsCollection
    .find({ owner_email: req.user.email })
    .sort({ created_at: -1 })
    .toArray();
  res.send(cars);
});

// update own car (private)
app.patch("/cars/:id", verifyToken, async (req, res) => {
  const id = req.params.id;
  if (!ObjectId.isValid(id)) {
    return res.status(404).send({ message: "Car not found" });
  }

  const car = await carsCollection.findOne({ _id: new ObjectId(id) });
  if (!car) {
    return res.status(404).send({ message: "Car not found" });
  }
  if (car.owner_email !== req.user.email) {
    return res.status(403).send({ message: "You can only update your own cars" });
  }

  const data = req.body;
  const updatedCar = {
    $set: {
      daily_price: Number(data.daily_price),
      description: data.description,
      availability: data.availability,
      image_url: data.image_url,
      car_type: data.car_type,
      pickup_location: data.pickup_location,
    },
  };

  const result = await carsCollection.updateOne({ _id: new ObjectId(id) }, updatedCar);
  res.send(result);
});

// delete own car (private)
app.delete("/cars/:id", verifyToken, async (req, res) => {
  const id = req.params.id;
  if (!ObjectId.isValid(id)) {
    return res.status(404).send({ message: "Car not found" });
  }

  const car = await carsCollection.findOne({ _id: new ObjectId(id) });
  if (!car) {
    return res.status(404).send({ message: "Car not found" });
  }
  if (car.owner_email !== req.user.email) {
    return res.status(403).send({ message: "You can only delete your own cars" });
  }

  const result = await carsCollection.deleteOne({ _id: new ObjectId(id) });
  res.send(result);
});

// ================= Bookings =================

// book a car (private)
app.post("/bookings", verifyToken, async (req, res) => {
  const { carId, driverNeeded, specialNote } = req.body;

  if (!ObjectId.isValid(carId)) {
    return res.status(404).send({ message: "Car not found" });
  }

  const car = await carsCollection.findOne({ _id: new ObjectId(carId) });
  if (!car) {
    return res.status(404).send({ message: "Car not found" });
  }
  if (car.availability !== "Available") {
    return res.status(400).send({ message: "This car is not available right now" });
  }
  if (car.owner_email === req.user.email) {
    return res.status(400).send({ message: "You cannot book your own car" });
  }

  // driver costs extra per day
  const driverCost = driverNeeded ? 1500 : 0;

  const booking = {
    car_id: car._id,
    car_name: car.car_name,
    car_image: car.image_url,
    car_type: car.car_type,
    pickup_location: car.pickup_location,
    daily_price: car.daily_price,
    driver_needed: driverNeeded ? "Yes" : "No",
    driver_cost: driverCost,
    total_price: car.daily_price + driverCost,
    special_note: specialNote || "",
    user_email: req.user.email,
    user_name: req.user.name,
    booking_date: new Date(),
    status: "Confirmed",
  };

  const result = await bookingsCollection.insertOne(booking);

  // increase booking count of the car
  await carsCollection.updateOne({ _id: car._id }, { $inc: { booking_count: 1 } });

  res.send(result);
});

// bookings of the logged in user (private)
app.get("/my-bookings", verifyToken, async (req, res) => {
  const bookings = await bookingsCollection
    .find({ user_email: req.user.email })
    .sort({ booking_date: -1 })
    .toArray();
  res.send(bookings);
});

// cancel a booking (private - only the user who booked)
app.delete("/bookings/:id", verifyToken, async (req, res) => {
  const id = req.params.id;
  if (!ObjectId.isValid(id)) {
    return res.status(404).send({ message: "Booking not found" });
  }

  const booking = await bookingsCollection.findOne({ _id: new ObjectId(id) });
  if (!booking) {
    return res.status(404).send({ message: "Booking not found" });
  }
  if (booking.user_email !== req.user.email) {
    return res.status(403).send({ message: "You can only cancel your own booking" });
  }

  const result = await bookingsCollection.deleteOne({ _id: new ObjectId(id) });

  // reduce the booking count of the car
  await carsCollection.updateOne(
    { _id: new ObjectId(booking.car_id), booking_count: { $gt: 0 } },
    { $inc: { booking_count: -1 } }
  );

  res.send(result);
});

// run the server locally (Vercel uses the exported app)
if (!process.env.VERCEL) {
  app.listen(port, () => {
    console.log(`DriveFleet server is running on port ${port}`);
  });
}

module.exports = app;
