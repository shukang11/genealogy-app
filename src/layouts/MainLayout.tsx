import { JSXElement } from "solid-js";
import Navbar from "../components/Navbar";

interface MainLayoutProps {
  children?: JSXElement;
}

export default function MainLayout(props: MainLayoutProps) {
  return (
    <div class="has-navbar-fixed-top">
      <Navbar />
      <main class="container">
        <div class="section">
          {props.children}
        </div>
      </main>
    </div>
  );
} 