import { pool } from "../../db";
import type { Role } from "../../types";
import { AppError } from "../../utils/AppError";
import {
  asRecord,
  isNonEmptyString,
  isValidDateValue,
  throwValidationError,
} from "../../utils/validation";
import type { AppErrorItem as ValidationItem } from "../../utils/AppError";

const EVENT_FIELDS = [
  "title",
  "description",
  "category",
  "date",
  "location",
  "total_seats",
  "price",
] as const;

type EventField = (typeof EVENT_FIELDS)[number];

const validateEventInput = (
  body: Record<string, unknown>,
  requireAll: boolean,
): ValidationItem[] => {
  const errors: ValidationItem[] = [];

  const stringFields = ["title", "description", "category", "location"] as const;
  for (const field of stringFields) {
    const value = body[field];
    if (requireAll || value !== undefined) {
      if (!isNonEmptyString(value)) {
        errors.push({ field, message: `${field} is required` });
      }
    }
  }

  if (requireAll || body.date !== undefined) {
    if (!isValidDateValue(body.date)) {
      errors.push({ field: "date", message: "Valid date is required" });
    }
  }

  if (requireAll || body.total_seats !== undefined) {
    if (
      typeof body.total_seats !== "number" ||
      !Number.isInteger(body.total_seats) ||
      body.total_seats <= 0
    ) {
      errors.push({
        field: "total_seats",
        message: "total_seats must be an integer greater than 0",
      });
    }
  }

  if (requireAll || body.price !== undefined) {
    if (
      typeof body.price !== "number" ||
      !Number.isFinite(body.price) ||
      body.price < 0
    ) {
      errors.push({
        field: "price",
        message: "price must be a number greater than or equal to 0",
      });
    }
  }

  return errors;
};

const createEventIntoDB = async (payload: unknown, organizerId: number) => {
  const body = asRecord(payload);
  const errors = validateEventInput(body, true);
  if (errors.length > 0) {
    throwValidationError(errors);
  }

  const dateValue = new Date(body.date as string | number | Date).toISOString();

  const result = await pool.query(
    `
    INSERT INTO events (
      title, description, category, date, location,
      total_seats, available_seats, price, organizer_id
    )
    VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
    RETURNING *
    `,
    [
      body.title as string,
      body.description as string,
      body.category as string,
      dateValue,
      body.location as string,
      body.total_seats as number,
      body.price as number,
      organizerId,
    ],
  );

  return result.rows[0];
};

const getAllEventsFromDB = async (search?: string) => {
  const trimmedSearch = search?.trim();

  if (trimmedSearch) {
    const result = await pool.query(
      `
      SELECT * FROM events
      WHERE title ILIKE $1 OR description ILIKE $1
      ORDER BY created_at DESC, id DESC
      `,
      [`%${trimmedSearch}%`],
    );
    return result.rows;
  }

  const result = await pool.query(
    `SELECT * FROM events ORDER BY created_at DESC, id DESC`,
  );
  return result.rows;
};

const getEventByIdFromDB = async (id: number) => {
  const result = await pool.query(`SELECT * FROM events WHERE id = $1`, [id]);
  const event = result.rows[0];

  if (!event) {
    throw new AppError(404, "Event not found");
  }

  const organizerResult = await pool.query(
    `SELECT id, name, email FROM users WHERE id = $1`,
    [event.organizer_id],
  );

  return {
    ...event,
    organizer: organizerResult.rows[0] ?? null,
  };
};

const updateEventInDB = async (
  id: number,
  payload: unknown,
  userId: number,
  userRole: Role,
) => {
  const existingResult = await pool.query(
    `SELECT id, organizer_id FROM events WHERE id = $1`,
    [id],
  );
  const existing = existingResult.rows[0];

  if (!existing) {
    throw new AppError(404, "Event not found");
  }

  if (userRole !== "organizer" || existing.organizer_id !== userId) {
    throw new AppError(403, "Forbidden: you do not own this event");
  }

  const body = asRecord(payload);
  const providedFields = EVENT_FIELDS.filter(
    (field) =>
      Object.prototype.hasOwnProperty.call(body, field) &&
      body[field] !== undefined,
  );

  if (providedFields.length === 0) {
    throw new AppError(400, "Validation Error", [
      { field: "body", message: "At least one updatable field is required" },
    ]);
  }

  const errors = validateEventInput(body, false);
  if (errors.length > 0) {
    throwValidationError(errors);
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const lockedResult = await client.query(
      `SELECT * FROM events WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const lockedEvent = lockedResult.rows[0];

    if (!lockedEvent) {
      throw new AppError(404, "Event not found");
    }

    const setClauses: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    for (const field of providedFields) {
      let value: unknown = body[field];
      if (field === "date") {
        value = new Date(value as string | number | Date).toISOString();
      }
      setClauses.push(`${field} = $${paramIndex++}`);
      values.push(value);
    }

    if (providedFields.includes("total_seats")) {
      const soldResult = await client.query(
        `
        SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold
        FROM bookings
        WHERE event_id = $1 AND status = 'confirmed'
        `,
        [id],
      );
      const sold = Number(
        (soldResult.rows[0] as { sold?: number } | undefined)?.sold ?? 0,
      );
      const newTotal = body.total_seats as number;

      if (newTotal < sold) {
        throw new AppError(
          400,
          `total_seats cannot be less than confirmed tickets sold (${sold})`,
        );
      }

      setClauses.push(`available_seats = $${paramIndex++}`);
      values.push(newTotal - sold);
    }

    setClauses.push("updated_at = NOW()");
    values.push(id);

    const result = await client.query(
      `UPDATE events SET ${setClauses.join(", ")} WHERE id = $${paramIndex} RETURNING *`,
      values,
    );

    await client.query("COMMIT");
    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

const deleteEventFromDB = async (
  id: number,
  userId: number,
  userRole: Role,
) => {
  const existingResult = await pool.query(
    `SELECT id, organizer_id FROM events WHERE id = $1`,
    [id],
  );
  const existing = existingResult.rows[0];

  if (!existing) {
    throw new AppError(404, "Event not found");
  }

  if (userRole !== "organizer" || existing.organizer_id !== userId) {
    throw new AppError(403, "Forbidden: you do not own this event");
  }

  const confirmedResult = await pool.query(
    `
    SELECT COUNT(*)::int AS count
    FROM bookings
    WHERE event_id = $1 AND status = 'confirmed'
    `,
    [id],
  );
  const confirmedCount = Number(
    (confirmedResult.rows[0] as { count?: number } | undefined)?.count ?? 0,
  );

  if (confirmedCount > 0) {
    throw new AppError(
      400,
      "Event cannot be deleted because it has confirmed bookings",
    );
  }

  await pool.query(`DELETE FROM events WHERE id = $1`, [id]);
  return null;
};

export const eventService = {
  createEventIntoDB,
  getAllEventsFromDB,
  getEventByIdFromDB,
  updateEventInDB,
  deleteEventFromDB,
};
