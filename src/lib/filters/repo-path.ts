/** A repository's own page. GitHub names hold only letters, digits, "-", "_" and ".", so they need no encoding. */
export const repoPath = (nameWithOwner: string): string => `/repositories/${nameWithOwner}`;
