"use client";

import { useEffect, useState } from "react";
import {
  calculateShipping,
  type ShippingCountry
} from "@/lib/shipping";

export function useShipping(subtotal: number) {
  const [countries, setCountries] =
    useState<ShippingCountry[]>([]);

  const [country, setCountry] = useState("ES");
  const [loadingShipping, setLoadingShipping] =
    useState(true);

  const [shippingError, setShippingError] =
    useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const response = await fetch("/api/shipping", {
          cache: "no-store"
        });

        if (!response.ok) throw new Error();

        const data = await response.json();

        if (!Array.isArray(data)) throw new Error();

        if (active) {
          setCountries(data.filter(c => c.enabled));
        }
      } catch {
        if (active) {
          setShippingError(
            "No se pudieron consultar las tarifas. Recarga la pagina."
          );
        }
      } finally {
        if (active) setLoadingShipping(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, []);

  const selectedCountry =
    countries.find(c => c.code === country);

  let shipping: number | null = null;

  if (selectedCountry) {
    try {
      shipping = calculateShipping(
        Math.round(subtotal * 100),
        selectedCountry
      ) / 100;
    } catch {
      shipping = null;
    }
  }

  return {
    countries,
    country,
    setCountry,
    selectedCountry,
    shipping,
    loadingShipping,
    shippingError
  };
}