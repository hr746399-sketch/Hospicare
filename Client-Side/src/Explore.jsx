import {OrganisationDetails} from "./Outreach";
import {HeartButton,Rating} from "./ListingTools";
import { ngoTypes, ngoTypeLabel } from "../../ngo-types";
import { Feedback } from "./Feedback";
import CardSlider from "./CardSlider";
import { NearMe, distance } from "./components/Home/Sections/Header";
import { useState, useEffect } from "react";
import {
  Link,
  useSearchParams,
  useParams,
  useLocation,
} from "react-router-dom";
import {
  Search,
  MapPin,
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  ChevronRight,
  Hospital,
  FlaskConical,
  HandHeart,
  Phone,
  RefreshCw,
  Clock,
  Stethoscope,
} from "lucide-react";
import {
  api,
  useApp,
  labels,
  names,
  Title,
  Field,
  Form,
  specials,
  Empty,
  dateAt,
  nice,
} from "./shared";
function SearchBar({ role = "doctor", initial = {} }) {
  const { nav, paths, data } = useApp();
  const cities = [
    ...new Set(
      data[role === "doctor" ? "hospital" : role]
        .map((x) => x.city)
        .filter(Boolean),
    ),
  ].sort();
  return (
    <form
      className="search"
      onSubmit={(e) => {
        e.preventDefault();
        nav(
          paths[role] +
            "?" +
            new URLSearchParams({
              ...initial,
              ...Object.fromEntries(new FormData(e.currentTarget)),
            }),
        );
      }}
    >
      <label>
        <MapPin />
        <select name="city" aria-label="City" defaultValue={initial.city}>
          <option value="">All cities</option>
          {cities.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        <Search />
        <input
          name="q"
          aria-label="Search directory"
          defaultValue={initial.q}
          placeholder={
            {
              doctor: "Doctor, speciality or hospital",
              hospital: "Hospital or service",
              lab: "Lab or test name",
              ngo: "Organisation or cause",
            }[role]
          }
        />
      </label>
      <button>
        <Search size={19} /> Search
      </button>
    </form>
  );
}
function photo(r, p) {
  const f = p[r + "Image"];
  if (/^[a-f0-9]{48}\.webp$/.test(f))
    return "/api/photo/" + r + "/" + p._id + "/" + f;
  if (
    /^(doctor-(0[1-8]\.webp|thumb-0[123]\.jpg)|hospital0[147]\.jpg|hospital0[456]\.webp)$/.test(
      f,
    )
  )
    return "/" + f;
  return {
    lab: "/lab-image.webp",
    ngo: "/NGO-donations.jpg",
    hospital: "/hospital01.jpg",
  }[r];
}
export function Portrait({ role, item }) {
  const url = photo(role, item);
  return url ? (
    <img className="photo" src={url} loading="lazy" alt="" />
  ) : (
    <div className="photo fallback">
      <Stethoscope size={52} />
    </div>
  );
}
export function Cards({ role, items, speciality = "", grid = false }) {
  const { data } = useApp();
  const cards = items.map((p) => {
    const h = data.hospital.find((x) => x._id === p.hospitalId) || p;
    return (
      <div className="save-card" key={p._id}><Link
        className={"card listing " + role}
        to={
          (role === "hospital"
            ? "/hospitalDetails/"
            : "/details/" + role + "/") +
          p._id +
          (speciality ? "?speciality=" + encodeURIComponent(speciality) : "")
        }
      >
        <Portrait role={role} item={p} />
        <div className="content">
          <small>{role==="ngo"?ngoTypeLabel(p.ngoType):p.speciality || p.hospitalType || labels[role]}</small>
          <h3>{p[names[role]]}</h3>
          {p.gallery?.length>0 && <small>{p.gallery.length} listing photo{p.gallery.length===1?"":"s"}</small>}
          <p>
            <MapPin size={16} />
            {role === "doctor" ? h.hospitalName + ", " : ""}
            {h.city}
            {p.distance != null ? " · " + p.distance.toFixed(1) + " km" : ""}
          </p>
          <Rating rating={p.rating}/>
          <p>
            {role === "doctor"
              ? p.experience + " years of experience"
              : role === "lab"
                ? p.testsAvailable.join(" · ")
                : p.about || p.services || p.address}
          </p>
          <div className="split">
            <b>
              {role === "doctor"
                ? "₹" + p.consultationFee + " / visit"
                : "View details"}
            </b>
            <span className="textlink">
              {role === "doctor" ? "View details" : ""}
              <ArrowRight size={18} />
            </span>
          </div>
        </div>
      </Link><HeartButton role={role} item={p}/></div>
    );
  });
  return grid ? (
    <div className="grid">{cards}</div>
  ) : (
    <CardSlider label={labels[role]}>{cards}</CardSlider>
  );
}
export function Directory({ role }) {
  const [grid, setGrid] = useState(false);
  const { data, paths, refresh, me, position, setPosition } = useApp(),
    [params, set] = useSearchParams();
  const filters = Object.fromEntries(params);
  const { q = "", city, speciality, sort, hospital } = filters;
  const [radius, limit] = useState(25);
  const nearby = role === "hospital" && position;
  const items = data[role]
    .map((p) => (nearby ? { ...p, distance: distance(position, p) } : p))
    .filter((p) => {
      const h = data.hospital.find((x) => x._id === p.hospitalId) || p;
      return (
        (!nearby || (p.distance != null && p.distance <= radius)) &&
        (role!=="ngo" || !filters.type || (p.ngoType||"general")===filters.type) &&
        (!city || city === h.city) &&
        (!hospital || p.hospitalId === hospital) &&
        (!speciality ||
          (role === "hospital"
            ? data.doctor.some(
                (d) => d.hospitalId === p._id && d.speciality === speciality,
              )
            : speciality === p.speciality)) &&
        [
          p[names[role]],
          p.speciality,
          h.hospitalName,
          h.city,
          h.address,
          h.state,
          role === "hospital"
            ? data.doctor
                .filter((d) => d.hospitalId === p._id)
                .map((d) => d.name + " " + d.speciality)
            : "",
          p.testsAvailable,
          role==="ngo" ? "NGO "+ngoTypeLabel(p.ngoType)+(p.ngoType==="old-age-home"?" oldage home old-age home":"") : "",
          p.about,
          p.services,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase().trim())
      );
    });
  if (nearby) items.sort((a, b) => a.distance - b.distance);
  if (sort === "fee")
    items.sort((a, b) => a.consultationFee - b.consultationFee);
  if (sort === "years") items.sort((a, b) => b.experience - a.experience);
  return (
    <div className="wrap page">
      <Title>
        {labels[role]}
      </Title>
      <SearchBar key={params.toString()} role={role} initial={filters} />
      <div className="filters">
        <b>{items.length} results</b>
        {role==="ngo" && <select aria-label="Organisation type" value={filters.type||""} onChange={e=>set({...filters,type:e.target.value})}>
          <option value="">All organisations</option>
          {Object.entries(ngoTypes).map(([key,name])=><option key={key} value={key}>{name}</option>)}
        </select>}
        {role === "hospital" && (
          <>
            <NearMe />
            <select
              aria-label="Hospital speciality"
              value={speciality || ""}
              onChange={(e) => set({ ...filters, speciality: e.target.value })}
            >
              <option value="">All specialities</option>
              {[...new Set(data.doctor.map((d) => d.speciality))].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            {nearby && (
              <>
                <select
                  aria-label="Radius"
                  value={radius}
                  onChange={(e) => limit(+e.target.value)}
                >
                  {[5, 10, 25, 50, 100, 500].map((n) => (
                    <option value={n} key={n}>
                      Within {n} km
                    </option>
                  ))}
                </select>
                <button className="plain" onClick={() => setPosition(null)}>
                  Turn off location
                </button>
                <small>
                  Straight-line distance · Listings without coordinates are
                  hidden.
                </small>
              </>
            )}
          </>
        )}
        {role === "doctor" && (
          <>
            <select
              aria-label="Speciality"
              value={speciality || ""}
              onChange={(e) => set({ ...filters, speciality: e.target.value })}
            >
              <option value="">All specialities</option>
              {[...new Set(data.doctor.map((x) => x.speciality))].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label="Order"
              value={sort || ""}
              onChange={(e) => set({ ...filters, sort: e.target.value })}
            >
              <option value="">Sort by</option>
              <option value="fee">Lowest fee</option>
              <option value="years">Most experience</option>
            </select>
          </>
        )}
        <Link onClick={() => setPosition(null)} to={paths[role]}>
          Clear filters
        </Link>
        {items.length > 1 && (
          <button
            type="button"
            className="outline"
            onClick={() => setGrid(!grid)}
          >
            {grid ? "Slider view" : "Grid view"}
          </button>
        )}
        <button className="plain" aria-label="Refresh" onClick={refresh}>
          <RefreshCw size={18} />
        </button>
      </div>
      {items.length ? (
        <Cards role={role} speciality={speciality} items={items} grid={grid} />
      ) : (
        <Empty>
          No matches found. Try another city or{" "}
          <Link onClick={() => setPosition(null)} to={paths[role]}>
            clear filters
          </Link>
          .
        </Empty>
      )}
    </div>
  );
}
function useItem() {
  const { data } = useApp(),
    { role, id } = useParams();
  const item = Array.isArray(data[role])
    ? data[role].find((x) => x._id === id)
    : null;
  const hospital = data.hospital.find((x) => x._id === item?.hospitalId);
  return { role, item, hospital, id };
}
export function PatientOnly({ children }) {
  const { me } = useApp(),
    loc = useLocation();
  if (!me)
    return (
      <Link
        className="btn"
        to={"/login?next=" + encodeURIComponent(loc.pathname + loc.search)}
      >
        Sign in as patient <ArrowRight size={16} />
      </Link>
    );
  if (
    me.role === "patient" &&
    (!me.user.reviewPassed || me.user.approvalStatus !== "Approved")
  )
    return (
      <Link className="btn" to="/dashboard">
        Complete verification
      </Link>
    );
  return me.role === "patient" ? (
    children
  ) : (
    <p>Use a patient account for this service.</p>
  );
}
import { Gallery } from "./Gallery";
export function Details() {
  const { role, item: p, hospital, id } = useItem(),
    { data, paths, show, nav } = useApp();
  if (!p) return <Empty>Listing unavailable.</Empty>;
  const h = hospital || p,
    list = data.doctor.filter((d) => d.hospitalId === id);
  return (
    <div className="wrap page">
      <Link to={paths[role]}>← All {labels[role]}</Link>
      <div className="detail card">
        <Portrait role={role} item={p} />
        <div>
          <small>{role==="ngo"?ngoTypeLabel(p.ngoType):p.speciality || p.hospitalType || labels[role]}</small>
          <h2>{p[names[role]]}</h2><Rating rating={p.rating}/><HeartButton inline role={role} item={p}/>
          {hospital && (
            <>
              <Link to={"/details/hospital/" + h._id}>{h.hospitalName}</Link>
              <p>
                {p.qualification} · {p.experience} years of experience · ₹
                {p.consultationFee} per visit
              </p>
            </>
          )}
          <p>{p.about || p.services}</p>
          <p>
            {h.address}, {h.city} {h.state}
          </p>
          {(h.phoneNumber || p.phone) && (
            <a className="textlink" href={"tel:" + (h.phoneNumber || p.phone)}>
              <Phone size={16} />
              {h.phoneNumber || p.phone}
            </a>
          )}
          {p.testsAvailable && <p>{p.testsAvailable.join(" · ")}</p>}
          {["doctor", "lab"].includes(role) && (
            <p>
              <Link className="btn" to={"/book/" + role + "/" + id}>
                <CalendarDays size={18} />
                Choose appointment
              </Link>
            </p>
          )}
          {role==="doctor" && <PatientOnly><Link className="btn outline" to={"/dashboard/chat?doctor="+id}>Chat with doctor</Link></PatientOnly>}
          {role === "ngo" && (
            <PatientOnly>
              <Form
                button="Send to this NGO"
                submit={async (b) => {
                  await api("messages", { ...b, id });
                  show("Request sent");
                  nav("/dashboard/community");
                }}
              >
                <Field
                  type="area"
                  name="message"
                  label="How would you like to help?"
                />
              </Form>
            </PatientOnly>
          )}
        </div>
      </div>
      <Gallery key={id} role={role} item={p} />
      {hospital?.gallery?.length > 0 && <><h3>{hospital.hospitalName}</h3><Gallery key={hospital._id} role="hospital" item={hospital} /></>}
      {role==="ngo"&&<OrganisationDetails key={id} item={p} />}
      <Feedback key={role + id} role={role} id={id} />
      {role === "hospital" && (
        <>
          <Title>Doctors at this hospital</Title>
          {list.length ? (
            <Cards role="doctor" items={list} />
          ) : (
            <Empty>No doctors listed yet.</Empty>
          )}
        </>
      )}
    </div>
  );
}
export function Book() { return <PatientOnly><BookingForm /></PatientOnly>; }
function BookingForm() {
  const { role, item: p, id, hospital } = useItem(),
    { nav, show } = useApp(),
    [params] = useSearchParams();
  const [date, setDate] = useState(params.get("date") || dateAt(1)),
    [times, setTimes] = useState([]),
    [time, pick] = useState(""),
    [reload, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setTimes(null);
    pick("");
    api("slots?" + new URLSearchParams({ role, id, date }))
      .then((v) => {
        if (active) {
          setTimes(v);
          if (
            !reload &&
            date === params.get("date") &&
            v.includes(params.get("time"))
          )
            pick(params.get("time"));
        }
      })
      .catch(() => active && setTimes(false));
    return () => {
      active = false;
    };
  }, [date, role, id, reload]);
  if (!p || !["doctor", "lab"].includes(role))
    return <Empty>Listing unavailable.</Empty>;
  const replace = params.get("replace");
  return (
    <div className="wrap page narrow">
      <Link to={"/details/" + role + "/" + id}>← View details</Link>
      <Title>{replace ? "Reschedule visit" : "Book a visit"}</Title>
      <section className="card pad">
        <h3>{p[names[role]]}</h3>
          {p.gallery?.length>0 && <small>{p.gallery.length} listing photo{p.gallery.length===1?"":"s"}</small>}
        <p>
          {hospital
            ? hospital.hospitalName +
              " · ₹" +
              p.consultationFee +
              " · Pay online or at the facility"
            : p.address}
        </p>
        <Field
          type="date"
          name="date"
          label="Visit date (IST)"
          min={dateAt(0)}
          max={dateAt(30)}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <div className="times">
          {!times ? (
            times === null ? (
              "Checking availability…"
            ) : (
              <button onClick={() => retry(reload + 1)}>Retry</button>
            )
          ) : times.length ? (
            times.map((t) => (
              <button
                key={t}
                aria-pressed={time === t}
                className={time === t ? "" : "outline"}
                onClick={() => pick(t)}
              >
                {t}
              </button>
            ))
          ) : (
            "No open slots. Please choose another date."
          )}
        </div>
        <PatientOnly>
          <Form
            button={replace ? "Request new time" : "Request appointment"}
            submit={async (b) => {
              if (!time) throw Error("Choose a time first.");
              try {
                await api("book", {
                  ...b,
                  role,
                  id,
                  date,
                  time,
                  replace,
                  hospitalId: params.get("hospital") || hospital?._id,
                });
                show("Request sent for " + nice(date) + " · " + time);
                nav("/dashboard/visits");
              } catch (e) {
                retry(reload + 1);
                throw e;
              }
            }}
          >
            {role === "lab" ? (
              <Field name="test" options={p.testsAvailable} />
            ) : (
              <Field
                type="area"
                name="symptoms"
                label="Reason for visit (optional)"
                optional
              />
            )}
            {!replace && <label>Payment preference
              <select name="paymentMode"><option value="facility">Pay at facility</option><option value="online">Online after visit</option></select>
              <small>Online checkout is available in My account → Payments after completion when the facility has enabled it. You can still pay at the facility.</small>
            </label>}
            <small>
              Your request is awaiting confirmation. Check My account for
              updates.
            </small>
          </Form>
        </PatientOnly>
      </section>
    </div>
  );
}
