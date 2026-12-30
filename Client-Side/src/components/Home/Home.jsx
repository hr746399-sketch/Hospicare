import CardSlider from "../../CardSlider";
import { Link } from "react-router-dom";
import Header from "./Sections/Header";
import FindPage from "./Sections/FindPage";
import { useApp, Title, specials, labels } from "../../shared";
import { Cards } from "../../Explore";
import { Stethoscope } from "lucide-react";
import { Care } from "../../Care";
export default function Home() {
  const { me, data, paths } = useApp();
  if (me?.role === "patient")
    return (
      <div className="wrap page">
        <Care />
        <FindPage />
      </div>
    );
  return (
    <>
      <Header />
      <div className="wrap legacy">
        <FindPage />
        {data.doctor.length > 0 && (
          <Title to="/doctors">Browse by speciality</Title>
        )}
        <CardSlider className="specials" label="Specialities">
          {[...new Set(data.doctor.map((x) => x.speciality))].map((s, i) => {
            const Icon = specials.find((x) => x[0] === s)?.[1] || Stethoscope;
            return (
              <Link key={s} to={"/doctors?speciality=" + encodeURIComponent(s)}>
                <span className={"icon c" + (i % 8)}>
                  <Icon />
                </span>
                {s}
              </Link>
            );
          })}
        </CardSlider>
        {["hospital", "lab", "ngo", "doctor"].map(
          (r) =>
            data[r].length > 0 && (
              <section key={r}>
                <Title to={paths[r]}>
                  {
                    {
                      hospital: "Hospitals for you",
                      lab: "Lab testing services",
                      ngo: "Community partners",
                      doctor: "Meet our doctors",
                    }[r]
                  }
                </Title>
                <Cards role={r} items={data[r]} />
              </section>
            ),
        )}
        {data.notices.map((n) => (
          <div className="info" key={n._id}>
            {n.text}
          </div>
        ))}
      </div>
    </>
  );
}
