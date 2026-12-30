import CardSlider from "../../../CardSlider";
import { Link } from "react-router-dom";
const findPage = [
  ["Visit a Doctor", "image_pharm2.webp", "Book now", "/doctors"],
  ["Find a Hospital", "feature-01.webp", "Find now", "/hospitals"],
  ["Find a Lab", "lab-image.webp", "Book a test", "/labs"],
  ["Support an NGO", "NGO-donations.jpg", "Connect", "/community"],
];
export default function FindPage() {
  return (
    <div className="find-container">
      <h2>What are you looking for?</h2>
      <CardSlider label="Services" className="find-card-gallery">
        {findPage.map(([title, img, status, path]) => (
          <Link key={path} className="find-card" to={path}>
            <img src={"/" + img} alt="" />
            <div>
              <h3>{title}</h3>
              <span>{status} →</span>
            </div>
          </Link>
        ))}
      </CardSlider>
    </div>
  );
}
