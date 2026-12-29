export function calendar(visit) {
  const start = Date.parse(
    visit.appointmentDate + "T" + visit.appointmentTime + ":00+05:30",
  );
  if (!Number.isFinite(start)) return;
  const stamp = (ms) =>
    new Date(ms).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const text = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HospiCare//Appointments//EN",
    "BEGIN:VEVENT",
    "UID:" + visit._id + "@hospicare",
    "DTSTAMP:" + stamp(Date.now()),
    "DTSTART:" + stamp(start),
    "DTEND:" + stamp(start + 1800000),
    "SUMMARY:HospiCare appointment",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  const link = document.createElement("a");
  link.download = "HospiCare-visit.ics";
  link.href = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
