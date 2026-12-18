import { z } from "zod";

/** The id from a URL when it is a UUID, otherwise null, so a made-up URL is a 404 rather than a database error. */
export const uuidOrNull = (value: string) => (z.uuid().safeParse(value).success ? value : null);
