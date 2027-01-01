import type { Request, Response } from "express";
import { eventService } from "./event.service";
import sendResponse from "../../utils/sendResponse";
import { parseIdParam } from "../../utils/validation";
import { AppError } from "../../utils/AppError";

const createEvent = async (req: Request, res: Response) => {
  const organizerId = req.user?.id;
  if (organizerId === undefined) {
    throw new AppError(401, "Unauthorized access");
  }

  const result = await eventService.createEventIntoDB(req.body, organizerId);

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Event created successfully",
    data: result,
  });
};

const getAllEvents = async (req: Request, res: Response) => {
  const search = typeof req.query.search === "string" ? req.query.search : undefined;
  const result = await eventService.getAllEventsFromDB(search);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Events retrieved successfully",
    data: result,
  });
};

const getSingleEvent = async (req: Request, res: Response) => {
  const id = parseIdParam(req.params.id);
  const result = await eventService.getEventByIdFromDB(id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Event retrieved successfully",
    data: result,
  });
};

const updateEvent = async (req: Request, res: Response) => {
  const id = parseIdParam(req.params.id);
  const user = req.user;
  if (!user) {
    throw new AppError(401, "Unauthorized access");
  }

  const result = await eventService.updateEventInDB(
    id,
    req.body,
    user.id,
    user.role,
  );

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Event updated successfully",
    data: result,
  });
};

const deleteEvent = async (req: Request, res: Response) => {
  const id = parseIdParam(req.params.id);
  const user = req.user;
  if (!user) {
    throw new AppError(401, "Unauthorized access");
  }

  const result = await eventService.deleteEventFromDB(id, user.id, user.role);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Event deleted successfully",
    data: result,
  });
};

export const eventController = {
  createEvent,
  getAllEvents,
  getSingleEvent,
  updateEvent,
  deleteEvent,
};
