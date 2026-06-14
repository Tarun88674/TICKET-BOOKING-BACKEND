import mongoose from "mongoose";

const EventSchema =
  new mongoose.Schema(
    {
      title: String,
      venue: String,
      status: {
        type: String,
        default: "ACTIVE"
      }
    },
    {
      timestamps: true
    }
  );

const Event =
  mongoose.models.Event ||
  mongoose.model(
    "Event",
    EventSchema
  );

export default Event;
