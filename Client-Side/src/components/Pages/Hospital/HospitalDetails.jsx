import {HeartButton,Rating} from "../../../ListingTools";
import { Feedback } from "../../../Feedback";
import { useParams, Link, useSearchParams } from "react-router-dom";
import { useApp, Empty, Title } from "../../../shared";
import { Portrait, PatientOnly, Cards } from "../../../Explore";
import { Gallery } from "../../../Gallery";
import BookFeature from "./BookFeature";
export default function HospitalDetail() {
  const { id } = useParams(),
    { data, me } = useApp(),
    [params] = useSearchParams();
  const hospi = data.hospital.find((h) => h._id === id);
  if (!hospi)
    return (
      <Empty>
        This hospital is unavailable.{" "}
        <Link to="/hospitals">Find another hospital</Link>
      </Empty>
    );
  const doctors = data.doctor.filter((d) => d.hospitalId === id);
  return (
    <div className="wrap page hospital-detail-container">
      <Link to="/hospitals">← All hospitals</Link>
      <div className="card detail banner-section">
        <Portrait role="hospital" item={hospi} />
        <div className="details-header">
          <small>{hospi.hospitalType} · Approved listing</small>
          <h2>{hospi.hospitalName}</h2><Rating rating={hospi.rating}/><HeartButton inline role="hospital" item={hospi}/>
          <p>
            {hospi.address}, {hospi.city}, {hospi.state}
          </p>
          <p>{hospi.services}</p>
          <div className="filters">
            <a href={"tel:" + hospi.phoneNumber}>{hospi.phoneNumber}</a>
            {Number.isFinite(hospi.latitude) && (
              <a
                target="_blank"
                rel="noreferrer"
                href={
                  "https://www.google.com/maps/search/?api=1&query=" +
                  hospi.latitude +
                  "," +
                  hospi.longitude
                }
              >
                View on map ↗
              </a>
            )}
          </div>
        </div>
      </div>
      <Gallery key={id} role="hospital" item={hospi} />
      <Title>Book at {hospi.hospitalName}</Title>
      {!me && doctors.length > 0 && <Cards role="doctor" items={doctors} />}
      <PatientOnly><BookFeature
        key={id}
        id={id}
        doctors={doctors}
        initial={params.get("speciality") || ""}
      /></PatientOnly>
      <Feedback key={id} role="hospital" id={id} />
    </div>
  );
}
