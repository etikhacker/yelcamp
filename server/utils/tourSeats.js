const mongoose = require("mongoose");

function toObjectId(value) {
  const text = String(value || "");
  return mongoose.isValidObjectId(text) ? new mongoose.Types.ObjectId(text) : null;
}

/**
 * Builds an aggregation expression that reads one field of the departure
 * matching `departureId` from the tour's `departures` array.
 */
function departureField(departureId, field) {
  return {
    $let: {
      vars: {
        departure: {
          $arrayElemAt: [
            {
              $filter: {
                input: { $ifNull: ["$departures", []] },
                as: "d",
                cond: { $eq: ["$$d._id", departureId] },
              },
            },
            0,
          ],
        },
      },
      in: { $ifNull: [`$$departure.${field}`, 0] },
    },
  };
}

/**
 * Atomically reserves `seats` on a departure. Returns the updated tour or
 * null when the tour is missing/inactive or there are not enough free seats.
 */
async function holdSeats(Tour, tourId, departureId, seats) {
  const tourObjectId = toObjectId(tourId);
  const departureObjectId = toObjectId(departureId);
  const count = Number(seats);

  if (!tourObjectId || !departureObjectId || !Number.isInteger(count) || count < 1) {
    return null;
  }

  return Tour.findOneAndUpdate(
    {
      _id: tourObjectId,
      isActive: true,
      $expr: {
        $gte: [
          {
            $subtract: [
              departureField(departureObjectId, "seatsTotal"),
              departureField(departureObjectId, "seatsBooked"),
            ],
          },
          count,
        ],
      },
    },
    { $inc: { "departures.$[dep].seatsBooked": count } },
    { arrayFilters: [{ "dep._id": departureObjectId }], new: true }
  );
}

/**
 * Gives `seats` back to a departure. Never lets seatsBooked drop below zero.
 */
async function releaseSeats(Tour, tourId, departureId, seats) {
  const tourObjectId = toObjectId(tourId);
  const departureObjectId = toObjectId(departureId);
  const count = Number(seats);

  if (!tourObjectId || !departureObjectId || !Number.isInteger(count) || count < 1) {
    return null;
  }

  return Tour.updateOne(
    { _id: tourObjectId },
    { $inc: { "departures.$[dep].seatsBooked": -count } },
    {
      arrayFilters: [{ "dep._id": departureObjectId, "dep.seatsBooked": { $gte: count } }],
    }
  );
}

module.exports = { holdSeats, releaseSeats };
