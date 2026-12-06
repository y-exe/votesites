import type { Metadata } from "next";
import Gallery from "./gallery";

export const metadata: Metadata = { title: "3D装飾 現状一覧（仮）" };

export default function E3dGalleryPage() {
  return <Gallery />;
}
