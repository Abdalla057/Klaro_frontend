import { Link } from "react-router-dom";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { Button } from "../../../shared/ui/button/button";
import { Container } from "../../../shared/ui/container";
import { Heading, Text } from "../../../shared/ui/typography";
import { PRIMARY_CTA, ROUTES } from "../constants";
import { scrollToId } from "../lib/scroll";

const HIGHLIGHTS = ["Sans installation", "Accès par rôle", "Données centralisées"];

export function Hero() {
  return (
    <section
      id="accueil"
      className="relative isolate overflow-hidden bg-linear-to-br from-surface via-white to-brand-soft/70"
    >
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <div className="absolute -left-24 top-10 h-72 w-72 rounded-full bg-brand-soft/80 blur-3xl" />
        <div className="absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-brand-accent/10 blur-3xl" />
      </div>

      <Container className="relative grid items-center gap-14 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-24">
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand/10 bg-white px-3 py-1.5 text-xs font-semibold text-brand shadow-sm">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            La gestion des encaissements simplifiée
          </span>

          <Heading as="h1" size="4xl" className="mt-6 text-ink">
            Gérez vos encaissements <span className="text-brand-accent">en toute simplicité.</span>
          </Heading>

          <Text size="lg" className="mt-6 max-w-xl text-muted">
            Centralisez vos clients, suivez les montants dus et confirmez vos encaissements depuis une seule
            plateforme. Une solution conçue pour simplifier le suivi de votre activité au quotidien.
          </Text>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className={PRIMARY_CTA}>
              <Link to={ROUTES.register}>
                Commencer maintenant <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" onClick={() => scrollToId("fonctionnalites")}>
              Découvrir les fonctionnalités
            </Button>
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-center gap-2 text-sm text-muted">
                <Check className="h-4 w-4 text-brand-accent" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative animate-fade-up [animation-delay:120ms]">
          <div
            className="absolute -inset-6 rounded-[2.5rem] bg-linear-to-tr from-brand-soft via-white/40 to-brand-accent/15 blur-2xl"
            aria-hidden="true"
          />

          <figure className="relative mx-auto max-w-md overflow-hidden rounded-[2rem] border border-white/80 bg-white shadow-float ring-1 ring-brand/10">
            <img
              src="/image.jpeg"
              alt="Aperçu de la plateforme Klaro"
              className="h-full w-full object-cover"
              loading="eager"
              fetchPriority="high"
            />

            <div
              className="pointer-events-none absolute inset-0 bg-linear-to-t from-brand-dark/40 via-transparent to-transparent"
              aria-hidden="true"
            />

            <figcaption className="absolute inset-x-4 bottom-4 flex items-center gap-3 rounded-2xl border border-white/20 bg-brand-dark/70 px-4 py-3 text-white shadow-float backdrop-blur-md">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] text-white/70">Aperçu de la plateforme</p>
                <p className="truncate text-sm font-semibold">Une gestion claire et centralisée</p>
              </div>
            </figcaption>
          </figure>
        </div>
      </Container>
    </section>
  );
}
