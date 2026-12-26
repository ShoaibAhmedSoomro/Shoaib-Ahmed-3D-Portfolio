import type { CSSProperties, ReactNode } from "react";
import { careerEntries } from "../data/career";
import { credentials, process } from "../data/background";
import { yearsOfExperience } from "../data/profile";
import { projects } from "../data/projects";
import { stack } from "../data/stack";
import Logo from "./ui/Logo";

const EMAIL = "soomro.shoaibahmed@gmail.com";
const external = { target: "_blank", rel: "noopener noreferrer" };

/** One scene of the film. Order matters: see src/world/shots.ts. */
const Shot = ({ id, right, className = "", children }: { id?: string; right?: boolean; className?: string; children: ReactNode }) => (
  <section id={id} data-shot className={`shot ${right ? "right" : ""} ${className}`}>
    {children}
  </section>
);
/** Even scenes have their subject on the right and the words on the left; odd ones swap. */
const swap = (i: number) => i % 2 === 1;
const at = (i: number) => ({ "--i": i }) as CSSProperties;

const Skills = ({ items }: { items: string[] }) => (
  <ul className="names" style={at(2)}>
    {items.map((item) => <li key={item}>{item}</li>)}
  </ul>
);

const Page = () => {
  const years = yearsOfExperience();
  return (
    <>
      <a className="skip" href="#about">Skip to content</a>
      <header className="bar">
        <a href="#top" className="home" aria-label="Shoaib Ahmed, back to the start"><Logo /></a>
        <p className="clock"><span id="clock" aria-hidden="true">21:40</span></p>
        <nav aria-label="Primary">
          <a href="#about">About</a>
          <a href="#career">Career</a>
          <a href="#work">Work</a>
          <a href="#contact">Contact</a>
        </nav>
        <a className="resume" href="/resume/Shoaib_Ahmed.pdf" download="Shoaib_Ahmed_Resume.pdf">Résumé</a>
      </header>

      <main>
        <Shot id="top" className="hero">
          <h1 style={at(0)}>Shoaib <br />Ahmed</h1>
          <p className="lead" style={at(1)}>AI and full-stack developer. I build the agents and the web apps, then look after the servers they run on.</p>
          <a className="button" style={at(2)} href="#about">Start the night shift</a>
        </Shot>

        <Shot id="about">
          <h2 style={at(0)}>{years} years in IT, still at the desk</h2>
          <p className="lead" style={at(1)}>
            I build AI agents, WhatsApp and voice automation, and web apps with Node.js, React and Python, and I look
            after the Linux and cloud servers they run on.
          </p>
          <p style={at(2)}>BS in Computer Science. ISO 27001 Associate.</p>
        </Shot>

        <Shot id="skills">
          <h2 style={at(0)}>Frontend</h2>
          <p className="lead" style={at(1)}>I build web pages and apps that load quickly, work well on phones and are easy to use.</p>
          <Skills items={["JavaScript", "TypeScript", "React", "Next.js", "Three.js", "GSAP", "Tailwind CSS", "Responsive UI"]} />
        </Shot>

        <Shot>
          <h2 style={at(0)}>Backend and cloud</h2>
          <p className="lead" style={at(1)}>I build the server side: APIs, databases and hosting. I also set up and look after servers and cloud systems.</p>
          <Skills items={["Node.js", "Python", "MySQL", "Linux", "Google Cloud", "Microsoft 365", "CI/CD", "REST APIs"]} />
        </Shot>

        {careerEntries.map((job, i) => (
          <Shot key={job.company} id={i ? undefined : "career"} right={swap(i)} className="near">
            {i === 0 && <h2 style={at(0)} className="small">Career: every turbine is a job</h2>}
            <p className="year" style={at(0)}>{job.period}</p>
            <h3 style={at(1)}>{job.role.replace("Full-", "Full-\u2060")}</h3>
            <p className="where" style={at(1)}>{job.company}</p>
            <p style={at(2)}>{job.description}</p>
          </Shot>
        ))}

        <Shot id="stack">
          <h2 style={at(0)}>The tools I steer by</h2>
          <Skills items={stack.map(([name]) => name)} />
        </Shot>

        {projects.map((project, j) => (
          <Shot key={project.id} id={j ? undefined : "work"} right={swap(j)} className="near project">
            {j === 0 && <h2 style={at(0)} className="small">Selected work</h2>}
            <img src={project.image} alt={project.alt} width="1200" height="800" loading="lazy" />
            <h3 style={at(0)}>{project.title}</h3>
            <p className="where" style={at(1)}>{project.category}</p>
            <p style={at(1)}>{project.tools}</p>
            <a className="button" style={at(2)} href={project.link} {...external}>View {project.title} on GitHub</a>
          </Shot>
        ))}

        <Shot id="background" className="day tall">
          <h2 style={at(0)}>How I work</h2>
          <ol className="steps" style={at(1)}>
            {process.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}
          </ol>
          <h2 style={at(1)}>Education and certifications</h2>
          <dl className="papers" style={at(2)}>
            {credentials.map(([title, from]) => <div key={title}><dt>{title}</dt><dd>{from}</dd></div>)}
          </dl>
        </Shot>

        <Shot id="contact" className="day">
          <h2 style={at(0)}>Need help with servers, cloud or a web app?</h2>
          <p className="lead" style={at(1)}>I live in Sindh, Pakistan, and I am open to remote work or relocation.</p>
          <a className="button" style={at(2)} href={`mailto:${EMAIL}`}>{EMAIL}</a>
          <footer style={at(3)}>
            <nav aria-label="Social">
              <a href="https://github.com/ShoaibAhmedSoomro" {...external}>GitHub</a>
              <a href="https://linkedin.com/in/shoaibaofficial" {...external}>LinkedIn</a>
              <a href="https://instagram.com/Shoaib_AhmedSoomro" {...external}>Instagram</a>
              <a href="https://facebook.com/shoaibahmedsoomroofficial" {...external}>Facebook</a>
            </nav>
            <nav aria-label="Legal">
              <a href="/privacy">Privacy</a>
              <a href="/terms">Terms</a>
              <a href="/disclaimer">Disclaimer</a>
              <span>© {new Date().getFullYear()} Shoaib Ahmed</span>
            </nav>
          </footer>
        </Shot>
      </main>
    </>
  );
};

export default Page;
