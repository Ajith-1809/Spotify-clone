import { Code2, Github, Globe, Linkedin, Mail, Music2, Search, Sparkles, UserRound } from "lucide-react";
import { TopBar } from "../../components/shell/TopBar";

const DEVELOPER = {
  name: "Ajithkumar V",
  role: "Full-stack developer · Chennai, India",
  bio: "Ajith builds complete web apps, from the database to the screen. He works with React, Node.js, Spring Boot and PostgreSQL, and has shipped billing, HR and portfolio projects. This player is one of them.",
  links: [
    { label: "Portfolio", href: "https://ajith-hosting.web.app", icon: Globe },
    { label: "GitHub", href: "https://github.com/Ajith-1809", icon: Github },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/ajithkumar-v-1318441aa", icon: Linkedin },
    { label: "Email", href: "mailto:ajithkumar.v.dev@gmail.com", icon: Mail },
  ],
};

const FEATURES = [
  { icon: Search, title: "Search", text: "Songs, albums, artists and videos from one search box." },
  { icon: Music2, title: "Artist pages", text: "Top songs, the full catalog, albums and live videos." },
  { icon: Globe, title: "Your country", text: "The home and playlists pages follow the country in the top bar." },
  { icon: Sparkles, title: "Autoplay", text: "At the end of a queue, related songs and local hits keep playing." },
  { icon: UserRound, title: "No account", text: "Nothing to sign up for. The app keeps your queue in this browser." },
  { icon: Code2, title: "No ads", text: "No advertising, and no tracking beyond what the player needs." },
];

export default function AboutPage() {
  return (
    <>
      <TopBar />

      <section className="section" style={{ paddingTop: 8 }}>
        <h1 className="section-title" style={{ fontSize: "2rem", marginBottom: 8 }}>
          About this app
        </h1>
        <p className="page-subtitle">
          A Spotify-style web player. It finds music in a large online catalog and plays the
          audio in this page. The look, the shelves and the player copy the Spotify desktop app.
        </p>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <h2 className="section-title" style={{ fontSize: "1.25rem" }}>What it does</h2>
        <div className="about-grid" style={{ padding: 0 }}>
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <article className="about-card" key={title}>
              <Icon size={20} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section">
        <h2 className="section-title" style={{ fontSize: "1.25rem" }}>The developer</h2>
        <article className="about-card about-developer" style={{ maxWidth: 720 }}>
          <div className="dev-header">
            <div className="dev-avatar" aria-hidden="true">AV</div>
            <div>
              <p className="dev-name">{DEVELOPER.name}</p>
              <p className="dev-role">{DEVELOPER.role}</p>
            </div>
          </div>
          <p className="dev-bio">{DEVELOPER.bio}</p>
          <div className="about-links">
            {DEVELOPER.links.map(({ label, href, icon: Icon }) => (
              <a
                key={label}
                className="about-link"
                href={href}
                target={href.startsWith("mailto:") ? undefined : "_blank"}
                rel={href.startsWith("mailto:") ? undefined : "noreferrer"}
              >
                <Icon size={16} aria-hidden="true" />
                {label}
              </a>
            ))}
          </div>
        </article>
      </section>
    </>
  );
}
