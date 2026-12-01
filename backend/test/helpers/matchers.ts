export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const JWT_PATTERN = /^[\w-]+\.[\w-]+\.[\w-]+$/;

export const anyUuid = (): string => expect.stringMatching(UUID_PATTERN) as string;

export const anyJwt = (): string => expect.stringMatching(JWT_PATTERN) as string;
