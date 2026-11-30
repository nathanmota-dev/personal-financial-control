import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { CategoryOptionLabel } from "@/components/finance/category-markers/option-label";
import { CategoryMarkersProvider } from "@/components/finance/category-markers/provider";
import { distinctCategoryColor, findCatalogCategory } from "@/lib/category-markers";

it("draws catalog categories with their emoji and custom ones with the Settings colour", () => {
  const categories = [
    { id: "b", name: "Mercado" },
    { id: "a", name: "Coisa minha" },
    { id: "c", name: "Outra minha" },
  ];
  const { container } = render(
    <CategoryMarkersProvider categories={categories}>
      {categories.map((category) => <CategoryOptionLabel key={category.id} category={category} />)}
    </CategoryMarkersProvider>,
  );
  expect(screen.getByText(findCatalogCategory("Mercado")!.emoji)).toBeInTheDocument();
  const dots = [...container.querySelectorAll<HTMLElement>("[style]")].map((dot) => dot.style.backgroundColor);
  // Custom colours follow the id order, exactly as the Settings list assigns them.
  expect(dots).toEqual([distinctCategoryColor(0), distinctCategoryColor(1)].map((color) => {
    const probe = document.createElement("span");
    probe.style.backgroundColor = color;
    return probe.style.backgroundColor;
  }));
});

it("falls back to the catalog emoji outside the provider and to a neutral dot otherwise", () => {
  const { container } = render(
    <>
      <CategoryOptionLabel category={{ id: "x", name: "Mercado" }} />
      <CategoryOptionLabel category={{ id: "y", name: "Sem catálogo" }} />
    </>,
  );
  expect(screen.getByText(findCatalogCategory("Mercado")!.emoji)).toBeInTheDocument();
  expect(container.querySelector(".bg-content-subtle")).not.toBeNull();
  expect(screen.getByText("Sem catálogo")).toHaveAttribute("data-user-content");
});
