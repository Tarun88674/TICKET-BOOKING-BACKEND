import {
  createEventService,
} from "../services/event.service";

export const Mutation = {
  createEvent: async (
    _: any,
    args: any
  ) => {
    return createEventService(
      args.title,
      args.venue
    );
  },
};