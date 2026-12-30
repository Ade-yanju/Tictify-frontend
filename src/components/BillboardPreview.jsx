/* A still copy of the billboard, for previews (advertise form,
   advertiser page, admin review). Same look as components/Billboard. */
import BillboardArt from "./BillboardArt";
import "../styles/billboard.css";

export default function BillboardPreview({ headline, message, ctaLabel, imageUrl, brand, className = "" }) {
  return (
    <div className={`tbb tbb-preview ${className}`} aria-label="Billboard preview">
      <div className="tbb-inner">
        <div className="tbb-card">
          <BillboardArt imageUrl={imageUrl} brand={brand} headline={headline} />
          <span className="tbb-text">
            <span className="tbb-tag">Sponsored{brand ? <> · <em>{brand}</em></> : null}</span>
            <span className="tbb-headline">{headline || "Your headline goes here"}</span>
            <span className="tbb-message">{message || "A short line about your event or brand"}</span>
          </span>
          <span className="tbb-cta">{ctaLabel || "Learn more"}</span>
        </div>
      </div>
    </div>
  );
}
