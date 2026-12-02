import { Link } from "react-router-dom";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { Button } from "../../../shared/ui/button/button";
import { Container } from "../../../shared/ui/container";
import { Heading, Text } from "../../../shared/ui/typography";
import { ROUTES } from "../constants";
import { scrollToId } from "../lib/scroll";
import { DashboardMock } from "./DashboardMock";

const HIGHLIGHTS = ["Sans installation", "Accès par rôle", "Données centralisées"];

export function Hero() {
  return (
    <section id="accueil" className="relative isolate overflow-hidden bg-brand-dark">
      <div className="absolute inset-0 -z-10" aria-hidden="true">
        <img
          src="/image.jpeg"
          alt=""
          className="h-full w-full object-cover"
          loading="eager"
          fetchPriority="high"
        />
        <div className="absolute inset-0 bg-linear-to-br from-brand-dark/95 via-brand-dark/85 to-brand/45" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,rgba(8,42,33,0.2),rgba(8,42,33,0.9))]" />
        <div className="absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-white/10 to-transparent" />
      </div>

      <Container className="relative grid items-center gap-14 py-20 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:py-28">
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white shadow-sm backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            La gestion des encaissements simplifiée
          </span>

          <Heading as="h1" size="4xl" className="mt-6 text-white">
            Gérez vos encaissements <span className="text-brand-soft">en toute simplicité.</span>
          </Heading>

          <Text size="lg" className="mt-6 max-w-xl text-white/75">
            Centralisez vos clients, suivez les montants dus et confirmez vos encaissements depuis une seule
            plateforme. Une solution conçue pour simplifier le suivi de votre activité au quotidien.
          </Text>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button
              asChild
              size="lg"
              className="bg-white text-brand shadow-float hover:bg-brand-soft focus-visible:ring-white/60"
            >
              <Link to={ROUTES.register}>
                Commencer maintenant <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="border-white/30 bg-white/5 text-white backdrop-blur-sm hover:border-white/50 hover:bg-white/10 hover:text-white"
              onClick={() => scrollToId("fonctionnalites")}
            >
              Découvrir les fonctionnalités
            </Button>
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-center gap-2 text-sm text-white/75">
                <Check className="h-4 w-4 text-brand-soft" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="animate-fade-up [animation-delay:120ms]">
          <DashboardMock />
        </div>
      </Container>
    </section>
  );
}
