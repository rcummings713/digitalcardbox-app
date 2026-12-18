import type { gatherings, greetings, scenes } from "./scene-copy.ts";
import { refreshedCardCopy } from "./studio-card-copy.ts";

// New editions of the early painted Studio collection. The original IDs
// still resolve their original art and coordinates in saved documents.
export const restoredScenes: typeof scenes = [
  ["rosewater", "Rosewater Peony", "cameo", "rose", "garden flowers"],
  ["meadow", "Little Meadow", "folio", "pearl", "engraving rabbit nursery"],
  ["citrus", "Citrus Terrace", "tide", "butter", "summer lemonade"],
  ["afterdark", "Garden After Dark", "cameo", "wine", "roses"],
  ["vowsfilm", "Vows on Film", "film", "coal", "silhouette city"],
  ["newsroom", "The Getaway Car", "film", "mint", "vintage"],
  ["collage", "Honeysuckle", "arch", "pine", "botanical wallpaper"],
  ["nocturne", "Champagne After Dark", "deco", "coal", "toast"],
  ["aisle", "An Aisle by the Sea", "alpine", "blue", "real scenery island sea coast Greece"],
  ["silk", "Silk & Promises", "cameo", "pearl", "gown"],
  ["gilded", "Gilded Vows", "seal", "pine", "Japanese gold screen"],
  ["hydrangea", "Something Blue", "cameo", "blue", "flowers"],
  ["portrait", "Hand in Hand", "arch", "pearl", "engagement rings"],
];

export const restoredGreetings: typeof greetings = [
  ["rosewater", "Wedding", "Heartfelt", "Anyone", ...refreshedCardCopy["studio-rosewater-v1"]],
  ["meadow", "Baby", "Heartfelt", "Anyone", ...refreshedCardCopy["studio-little-meadow-v1"]],
  ["citrus", "Wedding", "Heartfelt", "Anyone", ...refreshedCardCopy["studio-citrus-v1"]],
  ["afterdark", "Wedding", "Heartfelt", "Anyone", ...refreshedCardCopy["studio-night-garden-v1"]],
];

export const restoredGatherings: typeof gatherings = [
  ["rosewater", "Wedding", "In the garden where we met", "Iris & June", "Join us for vows among the peonies.", "Jun 12, 2027", "4 PM", "Rosewater Farm"],
  ["meadow", "Baby", "A baby shower for", "Lou & Kit", "Bring a favorite childhood story to pass along.", "Apr 18, 2027", "11 AM", "Meadow House"],
  ["citrus", "Wedding", "A toast to the newlyweds", "Alba & Leo", "Lunch on the terrace. Limoncello to follow.", "Jun 12, 2027", "1 PM", "Villa Limone"],
  ["afterdark", "Wedding", "When the garden lights come on", "Liv & Ezra", "Come see us get married under the roses.", "Sep 4, 2027", "7 PM", "West Garden"],
  ["vowsfilm", "Wedding", "Our favorite scene so far", "Theo & Sam", "A city hall wedding, then drinks upstairs.", "Mar 6, 2027", "3 PM", "City Hall"],
  ["newsroom", "Wedding", "Before we ride off together", "Lily & Max", "Come see us tie the knot.", "May 8, 2027", "2 PM", "The Old Station"],
  ["collage", "Wedding", "Please join us for the marriage of", "Nina & Miles", "Supper will be served in the orchard.", "Jun 12, 2027", "4 PM", "Kelmscott Manor"],
  ["nocturne", "Wedding", "We’re married! Come celebrate", "Pia & Noah", "The first cork pops at seven.", "Dec 4, 2027", "7 PM", "The Savoy"],
  ["aisle", "Wedding", "Our wedding on the Aegean", "Eleni & Tom", "Meet us on the terrace before sunset.", "Sep 4, 2027", "6 PM", "Oia, Santorini"],
  ["silk", "Wedding", "With our families beside us", "Rae & Louis", "We’d love you there when we make our vows.", "Feb 6, 2027", "4 PM", "The Grand Hall"],
  ["gilded", "Wedding", "A wedding by the water", "Aya & Ren", "Tea in the garden after the ceremony.", "Oct 2, 2027", "2 PM", "Willow Pavilion"],
  ["hydrangea", "Wedding", "Our something blue is the garden", "Willa & Jay", "Join us for our wedding by the old stone wall.", "Jun 12, 2027", "3 PM", "Blue Hill"],
  ["portrait", "Wedding", "We’re getting married", "Andie & Sol", "Walk with us to dinner after the ceremony.", "May 8, 2027", "5 PM", "The Courtyard"],
];
