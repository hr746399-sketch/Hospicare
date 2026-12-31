// Shared by the website, provider registration, administration and API.
export const ngoTypes = {
  general: "General NGO",
  orphanage: "Orphanage",
  "old-age-home": "Old Age Home",
};
export const ngoTypeLabel = (value) =>
  Object.hasOwn(ngoTypes, value) ? ngoTypes[value] : ngoTypes.general;
