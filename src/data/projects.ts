export interface Project {
  id: string;
  title: string;
  category: string;
  tools: string;
  image: string;
  alt: string;
  link: string;
}

export const projects: Project[] = [
  {
    id: "01",
    title: "Runqora",
    category: "Developer Tool · Desktop App",
    tools: "Rust: Apache, PHP and MariaDB in one clean window",
    image: "/images/work/runqora.webp",
    alt: "Runqora: local web stack app",
    link: "https://github.com/ShoaibAhmedSoomro/runqora",
  },
  {
    id: "02",
    title: "PropertyApp Lite",
    category: "Property Management",
    tools: "JavaScript, full leasing lifecycle for UAE-based real estate",
    image: "/images/work/propertyapp-lite.webp",
    alt: "PropertyApp Lite: property management platform",
    link: "https://github.com/ShoaibAhmedSoomro/PropertyApp-Lite",
  },
  {
    id: "03",
    title: "ShoaibNLP",
    category: "AI Agent · Any Model",
    tools: "React 19, Express 5, Vite: chat, tools, image, audio, video and 3D",
    image: "/images/work/shoaibnlp.webp",
    alt: "ShoaibNLP: AI agent for any model provider",
    link: "https://github.com/ShoaibAhmedSoomro/ShoaibNLP",
  },
  {
    id: "04",
    title: "ASICO Signature Generator",
    category: "Internal Tool · Bilingual",
    tools: "HTML, CSS, JavaScript: branded English/Arabic email signatures",
    image: "/images/work/signature-generator.webp",
    alt: "ASICO Signature Generator",
    link: "https://github.com/ShoaibAhmedSoomro/ASICO-Signature-Generator",
  },
  {
    id: "05",
    title: "Interactive Resume NextGen",
    category: "Portfolio · 3D",
    tools: "React 19, GSAP, Framer Motion, Three.js, glassmorphism",
    image: "/images/work/interactive-resume.webp",
    alt: "Shoaib Ahmed: Interactive Resume",
    link: "https://github.com/ShoaibAhmedSoomro/Shoaib-Ahmed-Resume",
  },
  {
    id: "06",
    title: "RDP Setup Studio",
    category: "Guide · Cloud PC",
    tools: "HTML, GitHub Actions, Tailscale: set up your own private Windows PC in the cloud",
    image: "/images/work/rdp-setup-studio.webp",
    alt: "RDP Setup Studio: step-by-step guide to a cloud Windows PC",
    link: "https://github.com/ShoaibAhmedSoomro/rdp-setup-studio",
  },
  {
    id: "07",
    title: "ShoaibCrypto",
    category: "Crypto · Market Data",
    tools: "PHP: real-time cryptocurrency market capitalization webapp",
    image: "/images/work/shoaibcrypto.webp",
    alt: "ShoaibCrypto: crypto market data",
    link: "https://github.com/ShoaibAhmedSoomro/ShoaibCrypto",
  },
];
