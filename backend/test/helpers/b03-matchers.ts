export const ISO_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;

export const anyIsoTimestamp = (): string => expect.stringMatching(ISO_TIMESTAMP_PATTERN) as string;
