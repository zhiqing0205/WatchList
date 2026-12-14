// This TMDB still shows an in-story account suspension message at full size.
// Avoid presenting it as a notice from the site. New artwork is unaffected.
export function displayBackdrop(path: string | null) {
  return path === "/dwFa86NGc8wkBs4xYc23ae5SDXs.jpg" ? null : path;
}
