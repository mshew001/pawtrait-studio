import type { PetDetails } from "./pet";

export interface SamplePhoto {
  id: string;
  file: string;
  title: string;
  photographer: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
  changes: string;
  pet: PetDetails;
}

export const SAMPLES: SamplePhoto[] = [
  {
    id: "tabby-blue",
    file: "samples/tabby-blue.jpg",
    title: "Blue-eyed tabby",
    photographer: "AdinaVoicu",
    license: "CC0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Tabby_cat_with_blue_eyes-3336579.jpg",
    changes: "Scaled to a 1280px JPEG for this demo.",
    pet: {
      name: "Miso",
      species: "Cat",
      age: "2 years",
      city: "George Town",
      rescuer: "Hearth & Whisker Foster",
      goal: 180,
      raised: 40,
      need: "Medical care",
      story:
        "Miso is a fictional name on a real CC0 photograph. The story is made up so you can see a card: a calm cat who needs a dental visit and a quiet foster while it heals.",
    },
  },
  {
    id: "ginger-far",
    file: "samples/ginger-far.jpg",
    title: "Ginger kitten, far away",
    photographer: "Panpanchik",
    license: "CC BY 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Ginger_kitten.jpg",
    changes: "Scaled to a 1280px JPEG for this demo.",
    pet: {
      name: "Pip",
      species: "Cat",
      age: "4 months",
      city: "Ipoh",
      rescuer: "Lane Street Rescue",
      goal: 120,
      raised: 15,
      need: "Food and boarding",
      story:
        "Pip is a fictional listing. The photograph is by Panpanchik, CC BY 4.0. The kitten is far from the camera, which is the case this studio is meant to catch.",
    },
  },
  {
    id: "cream-dog",
    file: "samples/cream-dog.jpg",
    title: "Cream dog on rocks",
    photographer: "Shanmugamp7",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Dog_1.jpg",
    changes: "Scaled to a 1280px JPEG for this demo. A card made from this photo stays under CC BY-SA 3.0.",
    pet: {
      name: "Batu",
      species: "Dog",
      age: "3 years",
      city: "Kota Bharu",
      rescuer: "East Coast Foster Circle",
      goal: 0,
      raised: 0,
      need: "Adoption",
      story:
        "Batu is a fictional name. The photograph is by Shanmugamp7, CC BY-SA 3.0. This sample shows a dog who is already close to the camera, with a busy background.",
    },
  },
  {
    id: "sleeping-cat",
    file: "samples/sleeping-cat.jpg",
    title: "Sleeping black cat",
    photographer: "Mith",
    license: "CC BY-SA 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Black_cat_with_a_TV_remote.jpg",
    changes: "Scaled to a 1280px JPEG for this demo. A card made from this photo stays under CC BY-SA 3.0.",
    pet: {
      name: "Soot",
      species: "Cat",
      age: "5 years",
      city: "Kuala Lumpur",
      rescuer: "Night Market Foster",
      goal: 240,
      raised: 80,
      need: "Sterilization",
      story:
        "Soot is a fictional listing on a photograph by Mith, CC BY-SA 3.0. The cat is asleep, so the eyes are not part of the ask. The couch is busy.",
    },
  },
];

export function sampleById(id: string | undefined): SamplePhoto | undefined {
  return SAMPLES.find((sample) => sample.id === id);
}

export function sampleUrl(sample: SamplePhoto): string {
  return `${import.meta.env.BASE_URL}${sample.file}`;
}
