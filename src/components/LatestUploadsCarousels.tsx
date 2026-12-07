"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Palette,
  Building2,
  ImageOff,
} from "lucide-react";
import { APP_URL } from "@/lib/network-data";
import type { LatestArtworkItem, LatestVenueItem } from "@/lib/latest-uploads";
import { useLanguage } from "@/context/LanguageContext";

interface LatestUploadsCarouselsProps {
  venues: LatestVenueItem[];
  artworks: LatestArtworkItem[];
}

function formatCurrency(price: string, currencyCode: string): string {
  const num = Number(price);
  if (!Number.isFinite(num) || num <= 0) return "";
  const symbol =
    currencyCode === "EUR" ? "€" : currencyCode === "USD" ? "$" : "£";
  return `${symbol}${num.toLocaleString("en-GB", { maximumFractionDigits: 0 })}`;
}

function formatShortDate(iso: string | null, lang: "en" | "es"): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat(lang === "es" ? "es-ES" : "en-GB", {
      day: "numeric",
      month: "short",
    }).format(date);
  } catch {
    return null;
  }
}

function CarouselControls({
  canScrollPrev,
  canScrollNext,
  onPrev,
  onNext,
  prevLabel,
  nextLabel,
}: {
  canScrollPrev: boolean;
  canScrollNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  prevLabel: string;
  nextLabel: string;
}) {
  return (
    <div className="flex items-center gap-2 shrink-0">
      <button
        type="button"
        onClick={onPrev}
        disabled={!canScrollPrev}
        aria-label={prevLabel}
        className="w-10 h-10 rounded-full border border-zinc-200 bg-white text-zinc-950 flex items-center justify-center shadow-sm transition-all hover:border-zinc-950 hover:bg-zinc-950 hover:text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <button
        type="button"
        onClick={onNext}
        disabled={!canScrollNext}
        aria-label={nextLabel}
        className="w-10 h-10 rounded-full border border-zinc-200 bg-white text-zinc-950 flex items-center justify-center shadow-sm transition-all hover:border-zinc-950 hover:bg-zinc-950 hover:text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
      >
        <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  );
}

function useHorizontalCarousel(itemCount: number) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(itemCount > 1);

  const updateScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanScrollPrev(el.scrollLeft > 4);
    setCanScrollNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = trackRef.current;
    if (!el) return;

    const onScroll = () => updateScrollState();
    const onResize = () => updateScrollState();
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [updateScrollState, itemCount]);

  const scrollByDirection = useCallback((direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(280, Math.floor(el.clientWidth * 0.8));
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  }, []);

  return {
    trackRef,
    canScrollPrev,
    canScrollNext,
    scrollPrev: () => scrollByDirection(-1),
    scrollNext: () => scrollByDirection(1),
  };
}

function SafeImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-zinc-100 text-zinc-400">
        <ImageOff className="w-8 h-8" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export default function LatestUploadsCarousels({
  venues,
  artworks,
}: LatestUploadsCarouselsProps) {
  const { lang, tr } = useLanguage();
  const displayVenues = venues.slice(0, 10);
  const displayArtworks = artworks.slice(0, 10);

  const venuesCarousel = useHorizontalCarousel(displayVenues.length);
  const artworksCarousel = useHorizontalCarousel(displayArtworks.length);

  return (
    <section id="network-preview" className="py-24 bg-[#fcfcfd]">
      <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
        {/* Section Intro */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 mb-14">
          <div className="max-w-2xl">
            <span className="px-3.5 py-1.5 rounded-full bg-brand-accent/20 border border-brand-accent/35 text-zinc-950 font-sans text-xs font-bold uppercase tracking-wider mb-4 inline-block">
              {tr("Our Network", "Nuestra Red")}
            </span>
            <h2 className="font-heading text-4xl sm:text-5xl font-extrabold tracking-tight text-zinc-950 mb-4 leading-tight">
              {tr(
                "Art Beyond Traditional Galleries",
                "Arte Más Allá de las Galerías Tradicionales"
              )}
            </h2>
            <p className="font-sans text-base sm:text-lg text-zinc-600 leading-relaxed">
              {tr(
                "Discover the latest venues and original artworks uploaded to ARTB2B. Browse new spaces joining our network and fresh works from independent artists.",
                "Descubre los últimos espacios y obras originales subidas a ARTB2B. Explora nuevos locales que se unen a nuestra red y obras recientes de artistas independientes."
              )}
            </p>
          </div>

          <div className="shrink-0">
            <Link
              href="/network"
              className="px-8 py-4 rounded-2xl bg-zinc-950 text-white hover:bg-zinc-800 transition-all border border-zinc-950 shadow-md hover:shadow-xl font-sans text-sm font-bold inline-flex items-center gap-2"
            >
              <span>{tr("Explore Our Network", "Explorar Nuestra Red")}</span>
              <ArrowRight className="w-4 h-4 text-brand-accent" />
            </Link>
          </div>
        </div>

        {/* CAROUSEL 1: LATEST VENUES */}
        <div className="mb-16">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-zinc-400 mb-1">
                <Building2 className="w-3.5 h-3.5 text-zinc-950" />
                <span>{tr("Latest Venues Uploaded", "Últimos Espacios Subidos")}</span>
                <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-bold text-[10px]">
                  {displayVenues.length}
                </span>
              </div>
              <h3 className="font-heading text-2xl sm:text-3xl font-bold text-zinc-950">
                {tr("Newest Participating Venues", "Nuevos Espacios Participantes")}
              </h3>
            </div>

            <CarouselControls
              canScrollPrev={venuesCarousel.canScrollPrev}
              canScrollNext={venuesCarousel.canScrollNext}
              onPrev={venuesCarousel.scrollPrev}
              onNext={venuesCarousel.scrollNext}
              prevLabel={tr("Previous venues", "Espacios anteriores")}
              nextLabel={tr("Next venues", "Siguientes espacios")}
            />
          </div>

          <div
            ref={venuesCarousel.trackRef}
            className="flex gap-6 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-4 -mx-6 px-6 sm:mx-0 sm:px-0"
          >
            {displayVenues.map((venue) => {
              const dateLabel = formatShortDate(venue.uploadedAt, lang);
              return (
                <a
                  key={venue.id}
                  href={APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group w-[82vw] sm:w-[340px] lg:w-[360px] shrink-0 snap-start rounded-[2rem] overflow-hidden bg-white border border-zinc-200/80 hover:border-zinc-950 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col"
                >
                  <div className="relative h-60 overflow-hidden bg-zinc-100">
                    <SafeImage
                      src={venue.photoUrl}
                      alt={venue.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
                      <span className="px-3 py-1 rounded-full bg-zinc-950/85 backdrop-blur-sm text-white font-sans text-[10px] font-bold uppercase tracking-wider truncate max-w-[70%]">
                        {venue.category}
                      </span>
                      {dateLabel && (
                        <span className="px-2.5 py-1 rounded-full bg-brand-accent/95 text-zinc-950 font-sans text-[10px] font-extrabold uppercase tracking-wider shrink-0">
                          {dateLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-6 flex-grow flex flex-col justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-1">
                        {venue.city}
                      </p>
                      <h4 className="font-heading text-xl font-bold text-zinc-950 mb-2 line-clamp-1">
                        {venue.name}
                      </h4>
                      <p className="font-sans text-xs text-zinc-600 leading-relaxed line-clamp-2">
                        {venue.description}
                      </p>
                    </div>

                    <div className="pt-4 mt-4 border-t border-zinc-100 flex items-center justify-between gap-2 text-xs text-zinc-500 font-sans">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <MapPin className="w-3.5 h-3.5 text-zinc-950 shrink-0" />
                        <span className="truncate">{venue.address || venue.city}</span>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-zinc-400 group-hover:text-zinc-950 shrink-0 transition-colors" />
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        </div>

        {/* CAROUSEL 2: LATEST ARTWORKS */}
        <div className="bg-white rounded-[2.5rem] border border-zinc-200/80 p-6 sm:p-10 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-zinc-400 mb-1">
                <Palette className="w-3.5 h-3.5 text-zinc-950" />
                <span>{tr("Latest Artworks Uploaded", "Últimas Obras Subidas")}</span>
                <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 font-bold text-[10px]">
                  {displayArtworks.length}
                </span>
              </div>
              <h3 className="font-heading text-2xl sm:text-3xl font-bold text-zinc-950">
                {tr("Fresh Works From ARTB2B Artists", "Obras Recientes de Artistas ARTB2B")}
              </h3>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-4">
              <a
                href={APP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-bold text-zinc-950 hover:underline inline-flex items-center gap-1"
              >
                <span>{tr("Browse all in app", "Ver todo en la app")}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>

              <CarouselControls
                canScrollPrev={artworksCarousel.canScrollPrev}
                canScrollNext={artworksCarousel.canScrollNext}
                onPrev={artworksCarousel.scrollPrev}
                onNext={artworksCarousel.scrollNext}
                prevLabel={tr("Previous artworks", "Obras anteriores")}
                nextLabel={tr("Next artworks", "Siguientes obras")}
              />
            </div>
          </div>

          <div
            ref={artworksCarousel.trackRef}
            className="flex gap-5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2"
          >
            {displayArtworks.map((artwork) => {
              const formattedPrice = artwork.price
                ? formatCurrency(artwork.price, artwork.currencyCode)
                : "";
              const dateLabel = formatShortDate(artwork.uploadedAt, lang);
              return (
                <a
                  key={artwork.id}
                  href={APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group w-[74vw] sm:w-[265px] lg:w-[275px] shrink-0 snap-start rounded-2xl overflow-hidden border border-zinc-200/80 hover:border-zinc-950 bg-zinc-50/60 hover:bg-white shadow-xs hover:shadow-lg transition-all duration-300 flex flex-col"
                >
                  <div className="relative h-64 overflow-hidden bg-zinc-100">
                    <SafeImage
                      src={artwork.imageUrl}
                      alt={artwork.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      {artwork.type && (
                        <span className="px-2.5 py-1 rounded-full bg-zinc-950/80 backdrop-blur-sm text-white font-sans text-[10px] font-bold uppercase tracking-wider truncate max-w-[65%]">
                          {artwork.type}
                        </span>
                      )}
                      {formattedPrice && (
                        <span className="px-2.5 py-1 rounded-full bg-brand-accent text-zinc-950 font-sans text-[10px] font-extrabold shrink-0">
                          {formattedPrice}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 flex-grow flex flex-col justify-between">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 line-clamp-1">
                        {artwork.collectionName}
                      </p>
                      <h4 className="font-heading text-sm font-bold text-zinc-950 mt-0.5 line-clamp-1">
                        {artwork.title}
                      </h4>
                      <p className="font-sans text-xs text-zinc-600 mt-1 line-clamp-1">
                        {tr("By", "Por")}{" "}
                        <span className="font-semibold text-zinc-950">
                          {artwork.artistName}
                        </span>
                      </p>
                    </div>

                    <div className="pt-3 mt-3 border-t border-zinc-200/70 flex items-center justify-between gap-2 text-[11px] text-zinc-500 font-sans">
                      <span className="truncate">
                        {[artwork.technique, artwork.dimensions]
                          .filter(Boolean)
                          .join(" · ") || tr("Original Artwork", "Obra Original")}
                      </span>
                      {dateLabel && (
                        <span className="shrink-0 font-semibold text-zinc-400">
                          {dateLabel}
                        </span>
                      )}
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
