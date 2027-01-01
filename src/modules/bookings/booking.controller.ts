import type { Request, Response } from "express";
import { bookingService } from "./booking.service";
import sendResponse from "../../utils/sendResponse";
import { parseIdParam } from "../../utils/validation";
import { AppError } from "../../utils/AppError";

const createBooking = async (req: Request, res: Response) => {
  const userId = req.user?.id;
  if (userId === undefined) {
    throw new AppError(401, "Unauthorized access");
  }

  const result = await bookingService.createBookingIntoDB(req.body, userId);

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "Tickets booked successfully",
    data: result,
  });
};

const getUserBookings = async (req: Request, res: Response) => {
  const userId = req.user?.id;
  if (userId === undefined) {
    throw new AppError(401, "Unauthorized access");
  }

  const result = await bookingService.getUserBookingsFromDB(userId);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Bookings retrieved successfully",
    data: result,
  });
};

const cancelBooking = async (req: Request, res: Response) => {
  const userId = req.user?.id;
  if (userId === undefined) {
    throw new AppError(401, "Unauthorized access");
  }

  const id = parseIdParam(req.params.id);
  const result = await bookingService.cancelBookingInDB(id, userId);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Booking cancelled successfully",
    data: result,
  });
};

export const bookingController = {
  createBooking,
  getUserBookings,
  cancelBooking,
};
