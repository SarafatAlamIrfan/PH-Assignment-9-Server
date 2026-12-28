# DriveFleet Server

Backend API for **DriveFleet**, a car rental platform. Built with Node.js, Express and MongoDB.

## Features

- REST API for cars and bookings stored in MongoDB
- JWT token stored in an **httpOnly cookie** and checked by `verifyToken` middleware
- Private APIs: add car, my cars, update car, delete car, book car, my bookings
- Search cars by name using MongoDB `$regex` and filter by car type
- `booking_count` of a car increases with `$inc` after every booking
- Owners can only update or delete their own cars
- Users can cancel their own bookings (booking count goes down)

## API Endpoints

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | `/jwt` | Logged in | Create JWT and store it in httpOnly cookie |
| POST | `/logout` | Public | Clear the JWT cookie |
| GET | `/cars?search=&type=&availability=&limit=` | Public | All cars with search and filter |
| GET | `/cars/:id` | Public | Single car details |
| POST | `/cars` | Private | Add a new car |
| GET | `/my-cars` | Private | Cars added by the logged in user |
| PATCH | `/cars/:id` | Private (owner) | Update a car |
| DELETE | `/cars/:id` | Private (owner) | Delete a car |
| POST | `/bookings` | Private | Book a car |
| GET | `/my-bookings` | Private | Bookings of the logged in user |
| DELETE | `/bookings/:id` | Private (booker) | Cancel a booking |

## Technologies

- Node.js
- Express.js
- MongoDB
- jsonwebtoken
- cookie-parser
- cors
- dotenv

## Run Locally

```bash
npm install
npm run dev
```

Create a `.env` file (see `.env.example`):

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
DB_NAME=drivefleet
JWT_SECRET=your_jwt_secret
CLIENT_URL=http://localhost:3000
```
