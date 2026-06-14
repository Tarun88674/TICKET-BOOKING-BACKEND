import Event from "../models/Event";

export const createEventService =
  async (
    title: string,
    venue: string
  ) => {
    return Event.create({
      title,
      venue
    });
  };

export const getEventsService =
  async () => {
    return Event.find();
  };