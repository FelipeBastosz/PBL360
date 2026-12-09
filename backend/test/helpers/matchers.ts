export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const JWT_PATTERN = /^[\w-]+\.[\w-]+\.[\w-]+$/;

export const anyUuid = (): string => expect.stringMatching(UUID_PATTERN) as string;

export const anyJwt = (): string => expect.stringMatching(JWT_PATTERN) as string;

export const ISO_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;

export const anyIsoTimestamp = (): string => expect.stringMatching(ISO_TIMESTAMP_PATTERN) as string;
