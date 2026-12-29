import { connect, uri, accounts, schedule, entities, Notice } from "./data.js";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
if (
  process.env.NODE_ENV === "production" ||
  !/^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/hospicare_(connected|test)$/.test(
    uri,
  )
)
  throw Error("Use a dedicated local demo database");
await connect();
if (
  (await Promise.all(Object.values(entities).map((m) => m.exists({})))).some(
    Boolean,
  )
)
  throw Error("Database already contains accounts. No demo accounts added.");
const raw = "DemoCare!2026",
  password = await bcrypt.hash(raw, 10),
  phone = "0000000000";
await accounts.admin.create({
  name: "Demo Admin",
  email: "admin@example.test",
  password,
});
await accounts.patient.create({
  fullName: "Aditi Rao",
  approvalStatus: "Approved",
  reviewPassed: true,
  emailVerified: true,
  city: "Delhi",
  need: "hospital",
  email: "patient@example.test",
  phone,
  password,
});
for (const [i, city] of ["Delhi", "Mumbai", "Bengaluru"].entries()) {
  const common = {
    phoneNumber: phone,
    city,
    state: city,
    address: "Example Road, " + city,
    registrationNumber: "DEMO" + i,
    approvalStatus: "Approved",
    reviewPassed: true,
    emailVerified: true,
    latitude: [28.6139, 19.076, 12.9716][i],
    longitude: [77.209, 72.8777, 77.5946][i],
  };
  const h = await accounts.hospital.create({
    ...common,
    hospitalName: [
      "Willow Medical Centre",
      "Harbour Hospital",
      "Lakeview Health",
    ][i],
    hospitalImage: ["hospital01.jpg", "hospital04.webp", "hospital06.webp"][i],
    hospitalType: "Multispeciality",
    contactPersonName: "Demo Manager",
    email: (i ? "hospital" + i : "hospital") + "@example.test",
    password,
  });
  await accounts.lab.create({
    ...common,
    labName: ["Vista Diagnostics", "Axis Labs", "Grove Diagnostics"][i],
    email: (i ? "lab" + i : "lab") + "@example.test",
    password: raw,
    testsAvailable: [
      "Complete blood count",
      "Lipid panel",
      "Thyroid profile",
      "Blood glucose",
    ],
  });
  for (const [j, speciality] of [
    "General Medicine",
    "Cardiology",
    "Dermatology",
    "Paediatrics",
    "Dentistry",
    "Neurology",
    "Orthopaedics",
    "Gynaecology",
  ].entries()) {
    const n = i * 8 + j;
    await accounts.doctor.create({
      name:
        "Dr. " +
        ["Meera", "Kabir", "Neha", "Asha", "Arun", "Riya", "Sara", "Dev"][j] +
        " " +
        ["Shah", "Kapoor", "Rao"][i],
      doctorImage: [
        "doctor-01.webp",
        "doctor-thumb-02.jpg",
        "doctor-07.webp",
        "doctor-04.webp",
        "doctor-05.webp",
        "doctor-06.webp",
        "doctor-03.webp",
        "doctor-08.webp",
      ][j],
      email: "doctor" + (n || "") + "@example.test",
      phone,
      password,
      speciality,
      experience: 5 + j,
      consultationFee: 400 + j * 50,
      hospitalId: h.id,
      verificationStatus: "Approved",
      hospitalConfirmed: true,
      reviewPassed: true,
      emailVerified: true,
      availableSlots: schedule,
      qualification: "MBBS",
    });
  }
  await entities.ngo.create({
    ...common,
    phone,
    email: "help" + i + "@example.test",
    password,
    name: ["Sunrise Foundation", "Open Hands", "Community Circle"][i],
    about: "Volunteer coordination and community support.",
  });
}
await Notice.create({
  text: "Demo directory · All providers and bookings are fictional. Use sample details only.",
});
await mongoose.disconnect();
