import { LightningElement, api, track } from "lwc";

export default class AccessTree extends LightningElement {
  _tree = [];
  hoveredId = null;

  @track displayTree = [];

  @api mode;

  @api
  get tree() {
    return this._tree;
  }
  set tree(value) {
    this._tree = value || [];
    // Create a fresh renderable copy any time parent sends new data
    this.displayTree = this.applyHoverToTree(this._tree, this.hoveredId);
  }

  handleMouseEnter(event) {
    this.hoveredId = event.currentTarget.dataset.id;
    this.displayTree = this.applyHoverToTree(this._tree, this.hoveredId);
  }

  handleMouseLeave() {
    this.hoveredId = null;
    this.displayTree = this.applyHoverToTree(this._tree, this.hoveredId);
  }

  applyHoverToTree(nodes, hoveredId) {
    const walk = (list) =>
      (list || []).map((n) => {
        const children = walk(n.children || []);
        const showHoverStar =
          hoveredId &&
          n.id === hoveredId &&
          n.canBePrimary === true &&
          n.isPrimary !== true;

        return {
          ...n,
          children,
          showHoverStar
        };
      });

    return walk(nodes);
  }

  handleToggleCheckbox(event) {
    const id = event.target.dataset.id;
    const checked = event.target.checked;

    this.dispatchEvent(
      new CustomEvent("checkchange", {
        detail: { id, checked, mode: this.mode },
        bubbles: true,
        composed: true
      })
    );
  }

  handleStarClick(event) {
    const accountId = event.currentTarget.dataset.id;

    this.dispatchEvent(
      new CustomEvent("primarychange", {
        detail: { accountId },
        bubbles: true,
        composed: true
      })
    );
  }

  rebroadcast(event) {
    this.dispatchEvent(
      new CustomEvent("checkchange", {
        detail: event.detail,
        bubbles: true,
        composed: true
      })
    );
  }

  rebroadcastPrimary(event) {
    this.dispatchEvent(
      new CustomEvent("primarychange", {
        detail: event.detail,
        bubbles: true,
        composed: true
      })
    );
  }

  /**
   * Fired by the search input.
   * Updates this.displayTree based on this.tree (the unfiltered tree).
   */
  @api
  applySearch(term) {
      term = term.trim().toLowerCase();
      // If empty, reset to full tree
      if (!term) {
          this.displayTree = [...this.tree];
          return;
      }

      this.displayTree = [...this.filterTreeByName(this.tree, term)];
  }

  /**
   * Returns a NEW tree that only includes nodes whose name matches `term`
   * or who have descendants that match `term`.
   *
   * @param {Array<{id: string, name: string, children: Array}>} nodes
   * @param {string} termLower already lowercased
   * @returns {Array<{id: string, name: string, children: Array}>}
   */
  filterTreeByName(nodes, termLower) {
      if (!Array.isArray(nodes) || !termLower) return nodes ?? [];

      const matches = (name) =>
          (name ?? "").toLowerCase().includes(termLower); // "wildcard" substring match

      const recurse = (node) => {
          const filteredChildren = (node.children ?? [])
              .map(recurse)
              .filter(Boolean);

          const selfMatches = matches(node.label);

          // Keep node if it matches OR any child matched
          if (selfMatches || filteredChildren.length) {
              return {
                  ...node,
                  // only show the matching sub-branches
                  children: filteredChildren
              };
          }

          // Drop node
          return null;
      };

      return nodes.map(recurse).filter(Boolean);
  }

}