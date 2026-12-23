import { useEffect, useState } from "react";
import "../../styles/Loading.css";
import { useLoading } from "../../context/LoadingProvider";
import Logo from "./Logo";
import { getSmoother } from "../../utils/smootherRegistry";

import Marquee from "react-fast-marquee";

const Loading = ({ percent }: { percent: number }) => {
  const { setIsLoading } = useLoading();
  const [loaded, setLoaded] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [clicked, setClicked] = useState(false);

  useEffect(() => {
    if (percent < 100) return;
    let t2: ReturnType<typeof setTimeout> | undefined;
    const t1 = setTimeout(() => {
      setLoaded(true);
      t2 = setTimeout(() => setIsLoaded(true), 1000);
    }, 600);
    return () => {
      clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
  }, [percent]);

  useEffect(() => {
    if (!isLoaded) return;
    let cancelled = false;
    let finishTimer: ReturnType<typeof setTimeout> | undefined;
    import("../../utils/initialFX").then((module) => {
      if (cancelled) return;
      setClicked(true);
      finishTimer = setTimeout(() => {
        module.initialFX?.();
        setIsLoading(false);
      }, 900);
    }).catch(() => {
      // Only the entrance animation is missing: show the page without it.
      if (cancelled) return;
      document.body.style.overflowY = "auto";
      getSmoother()?.paused(false);
      document.querySelector("main")?.classList.add("main-active");
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
      if (finishTimer) clearTimeout(finishTimer);
    };
  }, [isLoaded, setIsLoading]);

  function handleMouseMove(e: React.MouseEvent<HTMLElement>) {
    const { currentTarget: target } = e;
    const rect = target.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    target.style.setProperty("--mouse-x", `${x}px`);
    target.style.setProperty("--mouse-y", `${y}px`);
  }

  return (
    <>
      <div className="loading-header">
        <a href="/#" className="loader-title" data-cursor="disable">
          <Logo className="loader-logo" />
        </a>
        <div className={`loaderGame ${clicked && "loader-out"}`}>
          <div className="loaderGame-container">
            <div className="loaderGame-in">
              {[...Array(27)].map((_, index) => (
                <div className="loaderGame-line" key={index}></div>
              ))}
            </div>
            <div className="loaderGame-ball"></div>
          </div>
        </div>
      </div>
      <div className="loading-screen">
        <div className="loading-marquee">
          <Marquee>
            <span> An AI &amp; Full-Stack Developer</span> <span>An AI &amp; Full-Stack Engineer</span>
            <span> An AI &amp; Full-Stack Developer</span> <span>An AI &amp; Full-Stack Engineer</span>
          </Marquee>
        </div>
        <div
          className={`loading-wrap ${clicked && "loading-clicked"}`}
          onMouseMove={(e) => handleMouseMove(e)}
        >
          <div className="loading-hover"></div>
          <div className={`loading-button ${loaded && "loading-complete"}`}>
            <div className="loading-container">
              <div className="loading-content">
                <div className="loading-content-in">
                  Loading <span>{percent}%</span>
                </div>
              </div>
              <div className="loading-box"></div>
            </div>
            <div className="loading-content2">
              <span>Welcome</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Loading;

export const setProgress = (setLoading: (value: number) => void) => {
  let percent = 0;

  let interval = setInterval(() => {
    if (percent <= 50) {
      percent += Math.round(Math.random() * 5);
      setLoading(percent);
    } else {
      clearInterval(interval);
      interval = setInterval(() => {
        percent += Math.round(Math.random());
        setLoading(percent);
        if (percent > 91) clearInterval(interval);
      }, 350);
    }
  }, 100);

  const loaded = () =>
    new Promise<void>((resolve) => {
      clearInterval(interval);
      interval = setInterval(() => {
        if (percent < 100) {
          percent++;
          setLoading(percent);
        } else {
          resolve();
          clearInterval(interval);
        }
      }, 2);
    });

  const cancel = () => clearInterval(interval);

  return { loaded, cancel };
};
