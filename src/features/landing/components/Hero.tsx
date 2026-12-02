import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight, Check, CheckCircle2, Sparkles, Wallet } from "lucide-react";
import { Button } from "../../../shared/ui/button/button";
import { Container } from "../../../shared/ui/container";
import { Heading, Text } from "../../../shared/ui/typography";
import { PRIMARY_CTA, ROUTES } from "../constants";
import { scrollToId } from "../lib/scroll";

const HIGHLIGHTS = ["Sans installation", "Accès sécurisé par rôle", "Données centralisées"];

export function Hero() {
  return (
    <section id="accueil" className="relative isolate overflow-hidden bg-white">
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,#e8f3ed_0%,transparent_55%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_90%_20%,rgba(47,125,91,0.12)_0%,transparent_45%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(12,59,46,0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgba(12,59,46,0.05)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_74%)]" />
      </div>

      <Container className="relative grid items-center gap-14 py-16 lg:grid-cols-[1.02fr_0.98fr] lg:gap-12 lg:py-24 xl:py-28">
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand/10 bg-white/80 px-3 py-1.5 text-xs font-semibold text-brand shadow-sm backdrop-blur">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-brand-soft">
              <Sparkles className="h-3 w-3 text-brand-accent" aria-hidden="true" />
            </span>
            La plateforme tout-en-un pour vos encaissements
          </span>

          <Heading as="h1" size="5xl" className="mt-7 text-ink">
            Gérez vos encaissements{" "}
            <span className="text-brand-accent">avec une clarté totale.</span>
          </Heading>

          <Text size="lg" className="mt-6 max-w-xl text-muted">
            Centralisez vos clients, agents et opérations sur une seule interface. Suivez chaque montant,
            confirmez vos encaissements et gardez le contrôle de votre activité, où que vous soyez.
          </Text>

          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className={`${PRIMARY_CTA} shadow-float`}>
              <Link to={ROUTES.register}>
                Créer mon compte <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" onClick={() => scrollToId("fonctionnalites")}>
              Découvrir les fonctionnalités
            </Button>
          </div>

          <ul className="mt-9 flex flex-wrap gap-2.5">
            {HIGHLIGHTS.map((item) => (
              <li
                key={item}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-white/70 px-3.5 py-2 text-xs font-medium text-muted shadow-sm backdrop-blur"
              >
                <Check className="h-3.5 w-3.5 text-brand-accent" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative animate-fade-up [animation-delay:120ms]">
          <div
            className="absolute -inset-8 rounded-[3rem] bg-linear-to-tr from-brand-soft via-white/60 to-brand-accent/15 blur-2xl"
            aria-hidden="true"
          />
          <div
            className="absolute -left-6 top-12 hidden h-44 w-44 rounded-[2rem] border border-brand/10 bg-white/50 backdrop-blur-sm sm:block"
            aria-hidden="true"
          />

          <div className="relative mx-auto max-w-lg lg:max-w-none">
            <figure className="relative overflow-hidden rounded-[2rem] border border-white bg-white shadow-[0_35px_90px_-40px_rgba(12,59,46,0.45)] ring-1 ring-brand/10">
              <img
                src="/image.jpeg"
                alt="Aperçu de l'interface Klaro"
                className="h-auto w-full object-cover"
                loading="eager"
                fetchPriority="high"
              />
              <div
                className="pointer-events-none absolute inset-0 bg-linear-to-t from-brand-dark/35 via-transparent to-transparent"
                aria-hidden="true"
              />

              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3 sm:bottom-5 sm:left-5 sm:right-auto">
                <div className="flex items-center gap-2.5 rounded-2xl border border-white/25 bg-brand-dark/70 px-3.5 py-2.5 text-white shadow-float backdrop-blur-md">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-white/15">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[10px] leading-none text-white/70">Plateforme Klaro</p>
                    <p className="mt-1 text-xs font-semibold leading-none">Simple. Claire. Centralisée.</p>
                  </div>
                </div>
              </div>
            </figure>

            <div className="absolute -right-3 top-6 z-10 hidden items-center gap-3 rounded-2xl border border-border bg-white/95 px-4 py-3 shadow-menu backdrop-blur sm:flex lg:-right-5">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-soft text-brand">
                <Wallet className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[10px] text-muted">Solde disponible</p>
                <p className="text-sm font-semibold tabular-nums text-ink">1 250 000 F</p>
              </div>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-brand-accent">
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                +12 %
              </span>
            </div>

            <div className="absolute -left-3 bottom-20 z-10 hidden items-center gap-3 rounded-2xl border border-border bg-white/95 px-4 py-3 shadow-menu backdrop-blur sm:flex lg:-left-5">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-success-soft text-success">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[10px] text-muted">Encaissement confirmé</p>
                <p className="text-sm font-semibold tabular-nums text-ink">45 000 F</p>
              </div>
            </div>
          </div>

          <p className="mt-4 text-center text-[11px] text-muted">Aperçu de l'interface · données fictives</p>
        </div>
      </Container>
    </section>
  );
}
