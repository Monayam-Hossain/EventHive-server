import { pool } from "../../db";
import { AppError, type AppErrorItem } from "../../utils/AppError";
import {
  asRecord,
  parsePositiveInt,
  throwValidationError,
} from "../../utils/validation";

const createBookingIntoDB = async (payload: unknown, userId: number) => {
  const body = asRecord(payload);
  const errors: AppErrorItem[] = [];

  const eventId = parsePositiveInt(body.event_id);
  if (eventId === null) {
    errors.push({
      field: "event_id",
      message: "event_id must be a positive integer",
    });
  }

  const ticketsBooked = parsePositiveInt(body.tickets_booked);
  if (ticketsBooked === null) {
    errors.push({
      field: "tickets_booked",
      message: "tickets_booked must be an integer greater than 0",
    });
  }

  if (errors.length > 0) {
    throwValidationError(errors);
  }

  const eventIdValue = eventId as number;
  const ticketsValue = ticketsBooked as number;

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const eventResult = await client.query(
      `SELECT * FROM events WHERE id = $1 FOR UPDATE`,
      [eventIdValue],
    );
    const event = eventResult.rows[0];

    if (!event) {
      throw new AppError(404, "Event not found");
    }

    if (event.organizer_id === userId) {
      throw new AppError(403, "Organizers cannot book their own events");
    }

    if (new Date(event.date).getTime() < Date.now()) {
      throw new AppError(
        400,
        "Cannot book tickets for an event that has already passed",
      );
    }

    if (event.available_seats < ticketsValue) {
      throw new AppError(
        400,
        "Insufficient available seats for this event",
      );
    }

    const totalPrice = (Number(event.price) * ticketsValue).toFixed(2);

    const bookingResult = await client.query(
      `
      INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
      VALUES ($1, $2, $3, $4, 'confirmed')
      RETURNING id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at
      `,
      [eventIdValue, userId, ticketsValue, totalPrice],
    );

    await client.query(
      `
      UPDATE events
      SET available_seats = available_seats - $1, updated_at = NOW()
      WHERE id = $2
      `,
      [ticketsValue, eventIdValue],
    );

    await client.query("COMMIT");
    return bookingResult.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const getUserBookingsFromDB = async (userId: number) => {
  const result = await pool.query(
    `
    SELECT
      b.id,
      e.id AS event_id,
      e.title AS event_title,
      e.date AS event_date,
      e.location AS event_location,
      b.tickets_booked,
      b.total_price,
      b.status,
      b.created_at
    FROM bookings b
    JOIN events e ON e.id = b.event_id
    WHERE b.attendee_id = $1
    ORDER BY b.created_at DESC, b.id DESC
    `,
    [userId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    event: {
      id: row.event_id,
      title: row.event_title,
      date: row.event_date,
      location: row.event_location,
    },
    tickets_booked: row.tickets_booked,
    total_price: row.total_price,
    status: row.status,
    created_at: row.created_at,
  }));
};

const cancelBookingInDB = async (id: number, userId: number) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const bookingResult = await client.query(
      `SELECT * FROM bookings WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const booking = bookingResult.rows[0];

    if (!booking) {
      throw new AppError(404, "Booking not found");
    }

    if (booking.attendee_id !== userId) {
      throw new AppError(
        403,
        "Forbidden: you can only cancel your own bookings",
      );
    }

    if (booking.status === "cancelled") {
      throw new AppError(409, "Booking is already cancelled");
    }

    const eventResult = await client.query(
      `SELECT * FROM events WHERE id = $1 FOR UPDATE`,
      [booking.event_id],
    );
    const event = eventResult.rows[0];

    if (!event) {
      throw new AppError(404, "Event not found");
    }

    if (new Date(event.date).getTime() < Date.now()) {
      throw new AppError(
        400,
        "Cannot cancel a booking for an event that has already passed",
      );
    }

    const updatedResult = await client.query(
      `
      UPDATE bookings
      SET status = 'cancelled', updated_at = NOW()
      WHERE id = $1
      RETURNING id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at
      `,
      [id],
    );

    await client.query(
      `
      UPDATE events
      SET available_seats = available_seats + $1, updated_at = NOW()
      WHERE id = $2
      `,
      [booking.tickets_booked, booking.event_id],
    );

    await client.query("COMMIT");
    return updatedResult.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const bookingService = {
  createBookingIntoDB,
  getUserBookingsFromDB,
  cancelBookingInDB,
};
