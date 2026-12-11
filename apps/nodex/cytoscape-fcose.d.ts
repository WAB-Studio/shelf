// cytoscape-fcose ships no types: it is a Cytoscape extension registered with `cytoscape.use`.
declare module "cytoscape-fcose" {
  const fcose: import("cytoscape").Ext;
  export default fcose;
}
