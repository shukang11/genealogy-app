/**
 * Horizontal space for the modern tree.
 *
 * d3.tree places the bloodline anchor only. Each spouse is a card to the
 * right of that anchor, in data order. The separation value must include
 * every spouse, and d3 calls it with the two nodes in either order, so the
 * left node is identified from the tree, not from the argument order.
 */
(function (root) {
  "use strict";

  var cardW = 140;
  var cardH = 64;
  /** Gap between a person and each following spouse card. */
  var coupleGap = 8;
  /** Gap between neighboring households, siblings and cousins alike. */
  var neighborGap = 24;
  /** Vertical distance between generation anchors: one card plus the neighbor gap. */
  var depthPitch = cardH + neighborGap;

  /**
   * @param {object} node d3 hierarchy node whose person is at data.data
   * @returns {object | null}
   */
  function personOf(node) {
    return node && node.data && node.data.data ? node.data.data : null;
  }

  /**
   * @param {object} node
   * @returns {number}
   */
  function spouseCount(node) {
    var person = personOf(node);
    var spouses = person && person.spouses;
    return spouses && spouses.length ? spouses.length : 0;
  }

  /**
   * Center of spouse `index` relative to the bloodline anchor. Index 0 is
   * the spouse nearest the person; further spouses continue to the right.
   *
   * @param {number} index
   * @returns {number}
   */
  function spouseCenter(index) {
    return (index + 1) * (cardW + coupleGap);
  }

  /**
   * @param {object} node
   * @returns {number}
   */
  function leftExtent(node) {
    return cardW / 2;
  }

  /**
   * Distance from the bloodline anchor to the right edge of the last card.
   *
   * @param {object} node
   * @returns {number}
   */
  function rightExtent(node) {
    var count = spouseCount(node);
    if (!count) return cardW / 2;
    return spouseCenter(count - 1) + cardW / 2;
  }

  /**
   * Whether `a` sits to the left of `b` in child order. Spouses do not
   * change this; only the bloodline walk does.
   *
   * @param {object} a
   * @param {object} b
   * @returns {boolean}
   */
  function isLeftOf(a, b) {
    var pathA = [];
    var pathB = [];
    var node = a;
    while (node) {
      pathA.push(node);
      node = node.parent;
    }
    node = b;
    while (node) {
      pathB.push(node);
      node = node.parent;
    }
    pathA.reverse();
    pathB.reverse();

    var i = 0;
    var limit = pathA.length < pathB.length ? pathA.length : pathB.length;
    while (i < limit && pathA[i] === pathB[i]) i++;
    if (i >= pathA.length || i >= pathB.length || !pathA[i].parent) return false;

    var children = pathA[i].parent.children;
    return children.indexOf(pathA[i]) < children.indexOf(pathB[i]);
  }

  /**
   * Minimum anchor distance so the two households do not intersect.
   * d3 passes the pair in either order; the extra width stays on the
   * household that owns the spouses.
   *
   * @param {object} a
   * @param {object} b
   * @returns {number}
   */
  function separation(a, b) {
    var left = a;
    var right = b;
    if (!isLeftOf(a, b)) {
      left = b;
      right = a;
    }
    return rightExtent(left) + leftExtent(right) + neighborGap;
  }

  /**
   * Axis-aligned bounds of the person card and every spouse card.
   *
   * @param {object} node laid-out hierarchy node
   * @returns {{ left: number, right: number, top: number, bottom: number }}
   */
  function absoluteBounds(node) {
    return {
      left: node.x - leftExtent(node),
      right: node.x + rightExtent(node),
      top: node.y - cardH / 2,
      bottom: node.y + cardH / 2,
    };
  }

  /**
   * One label per horizontal row. The text uses the person's generation,
   * falling back to depth counted from the root. Nodes that share a y
   * share one label.
   *
   * @param {object[]} nodes laid-out hierarchy nodes
   * @returns {{ y: number, generation: number }[]}
   */
  function generationRows(nodes) {
    var seen = {};
    var rows = [];
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var key = String(node.y);
      if (seen[key]) continue;
      seen[key] = true;
      var person = personOf(node);
      var generation = person && person.generation ? person.generation : node.depth + 1;
      rows.push({ y: node.y, generation: generation });
    }
    rows.sort(function (a, b) { return a.y - b.y; });
    return rows;
  }

  root.GenealogyTreeMetrics = {
    cardW: cardW,
    cardH: cardH,
    depthPitch: depthPitch,
    coupleGap: coupleGap,
    neighborGap: neighborGap,
    spouseCenter: spouseCenter,
    leftExtent: leftExtent,
    rightExtent: rightExtent,
    separation: separation,
    absoluteBounds: absoluteBounds,
    generationRows: generationRows,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
