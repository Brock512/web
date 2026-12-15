import { Link } from "react-router-dom";
import { SiTiktok } from "@icons-pack/react-simple-icons";

export default function BrandMark() {
  return (
    <Link to="/" data-testid="brand-home-link" className="inline-flex items-center gap-2.5">
      <span className="relative grid size-9 place-items-center rounded-lg bg-black ring-1 ring-[#272732]">
        <SiTiktok size={18} color="#00F2EA" className="absolute -translate-x-[1.5px] -translate-y-[1.5px]" />
        <SiTiktok size={18} color="#FF004F" className="absolute translate-x-[1.5px] translate-y-[1.5px]" />
        <SiTiktok size={18} color="#FFFFFF" className="relative" />
      </span>
      <span className="font-heading text-lg font-bold tracking-tight text-white">
        TokPop<span className="text-[#00F2EA]"> Studio</span>
      </span>
    </Link>
  );
}
