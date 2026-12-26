import type { IconBaseProps } from "react-icons";

/** The four-colour Microsoft mark; icon packs only ship it in one colour. */
export const MicrosoftLogo = ({ size = 24 }: IconBaseProps) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 23 23">
    <path fill="#f25022" d="M1 1h10v10H1z" />
    <path fill="#7fba00" d="M12 1h10v10H12z" />
    <path fill="#00a4ef" d="M1 12h10v10H1z" />
    <path fill="#ffb900" d="M12 12h10v10H12z" />
  </svg>
);
