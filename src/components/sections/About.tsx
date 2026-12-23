import "../../styles/About.css";
import { yearsOfExperience } from "../../data/profile";

const About = () => {
  const years = yearsOfExperience();
  return (
    <div className="about-section" id="about">
      <div className="about-me">
        <h3 className="title">About Me</h3>
        <p className="para">
          I am an AI and full-stack developer with {years} years in IT. I build AI agents, WhatsApp and voice
          automation, and web apps with Node.js, React and Python, and I look after the Linux and cloud servers they
          run on.
        </p>
        <ul className="about-facts" aria-label="Quick facts">
          <li><strong>{years} years</strong> of experience</li>
          <li><strong>AI &amp; Full-Stack</strong> Developer</li>
          <li><strong>BS</strong> Computer Science</li>
          <li><strong>ISO 27001</strong> Associate</li>
        </ul>
      </div>
    </div>
  );
};

export default About;
