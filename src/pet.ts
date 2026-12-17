export const NEEDS = ["Adoption", "Medical care", "Food and boarding", "Sterilization"] as const;
export type Need = (typeof NEEDS)[number];
export const SPECIES = ["Cat", "Dog", "Other"] as const;
export type Species = (typeof SPECIES)[number];

export interface PetDetails {
  name: string;
  species: Species;
  age: string;
  city: string;
  rescuer: string;
  goal: number;
  raised: number;
  need: Need;
  story: string;
}

export function emptyPet(): PetDetails {
  return {
    name: "",
    species: "Cat",
    age: "",
    city: "",
    rescuer: "",
    goal: 200,
    raised: 0,
    need: "Medical care",
    story: "",
  };
}

export function petName(pet: PetDetails): string {
  const name = pet.name.trim();
  return name || "A friend";
}

export function rescuerName(pet: PetDetails): string {
  const name = pet.rescuer.trim();
  return name || "the rescuer you name";
}
