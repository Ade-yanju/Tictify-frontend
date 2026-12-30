/* The image panel of the billboard: the whole image (never cropped)
   over a blurred copy of itself; the brand's initial when there's none. */
import { billboardImage } from "../utils/billboard";

export default function BillboardArt({ imageUrl, brand, headline }) {
  const src = billboardImage(imageUrl);
  const initial = (brand || headline || "T").trim().charAt(0).toUpperCase();
  if (!src) {
    return <span className="tbb-art is-empty" aria-hidden="true"><b>{initial}</b></span>;
  }
  return (
    <span className="tbb-art" aria-hidden="true">
      <span className="tbb-art-blur" style={{ backgroundImage: `url("${src.replace(/"/g, "%22")}")` }} />
      <img src={src} alt="" decoding="async" />
    </span>
  );
}
