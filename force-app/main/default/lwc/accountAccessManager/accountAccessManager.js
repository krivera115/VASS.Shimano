import { LightningElement, api, track } from "lwc";
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import loadAccessTree from "@salesforce/apex/AccountAccessController.loadAccessTree";
import updateAgentAccess from "@salesforce/apex/AccountAccessController.updateAgentAccess";
import setAgentPrimaryAccount from "@salesforce/apex/AccountAccessController.setAgentPrimaryAccount";

// Custom Labels
import ADD_BUTTON_LABEL from '@salesforce/label/c.Add_Selected_GCRM';
import AVAILABLE_TO_ADD_LIST_LABEL from '@salesforce/label/c.Available_to_Add_GCRM';
import CURRENTLY_ACCESSIBLE_LIST_LABEL from '@salesforce/label/c.Currently_Accessible_GCRM';
import MANAGE_ACCOUNT_CARD_HEADER_LABEL from '@salesforce/label/c.Manage_Account_Access_GCRM';
import REMOVE_BUTTON_LABEL from '@salesforce/label/c.Remove_Selected_GCRM';
import SAVE_BUTTON_LABEL from '@salesforce/label/c.Save_Changed_GCRM';

export default class AccountAccessManager extends LightningElement {
  _recordId;
  loading = false;
  addSearchTerm;
  removeSearchTerm;
  searchTimeoutId; // number
  SEARCH_DEBOUNCE_MS = 300;
  MIN_SEARCH_CHARS = 2;

  @api
  get recordId() {
    return this._recordId;
  }
  set recordId(value) {
    this._recordId = value;
    if (value) {
      this.init();
    }
  }

  agentContactId;
  @api agentContactName;
  agentPrimaryAccountId;

  @api runningUserACRs = [];

  // Immutable full tree from Apex
  fullTree = [];

  @track leftTree = [];
  @track rightTree = [];

  // Pending changes (saved)
  pendingAddIds = new Set();
  pendingRemoveIds = new Set();

  // Current checkbox selections (move intent)
  selectedToAdd = new Set();
  selectedToRemove = new Set();

  // Populate Custom Labels
  addButtonLabel = '←  ' + ADD_BUTTON_LABEL;
  availableToAddLabel = AVAILABLE_TO_ADD_LIST_LABEL;
  currentlyAccessibleLabel = CURRENTLY_ACCESSIBLE_LIST_LABEL;
  manageAccountCardHeaderLabel = MANAGE_ACCOUNT_CARD_HEADER_LABEL;
  removeButtonLabel = REMOVE_BUTTON_LABEL + '  →';
  saveButtonLabel = SAVE_BUTTON_LABEL;

  async init() {
    try {
      this.loading = true;
      const res = await loadAccessTree({ 
        agentRecordId: this._recordId,
        agentContactIdOverride: this._recordId.startsWith('005') ? null : this._recordId
      });

      this.agentContactId = res.agentContactId;
      this.agentContactName = res.agentContactName;
      this.agentPrimaryAccountId = res.agentPrimaryAccountId;
      this.fullTree = res.fullTree || [];
      //console.log("FULL TREE RAW", JSON.stringify(this.fullTree, null, 2));

      this.pendingAddIds.clear();
      this.pendingRemoveIds.clear();
      this.selectedToAdd.clear();
      this.selectedToRemove.clear();

      this.rebuildDisplayTrees();
    } catch (e) {
      // eslint-disable-next-line no-console
      this.loading = false;
      console.error("Error loading access tree:", e);
      this.fullTree = [];
      this.leftTree = [];
      this.rightTree = [];
    }
  }

  async handlePrimaryChange(event) {
    try {
      const accountId = event.detail.accountId;

      await setAgentPrimaryAccount({
        agentContactId: this.agentContactId,
        newPrimaryAccountId: accountId
      });

      // reload fresh data
      await this.init();
    } catch (e) {
      console.error("Primary account update failed:", e);
    }
  }


  // Effective access = server truth +/- pending changes
  agentEffectivelyHasAccess(accountId, serverAgentHasAccess) {
    if (this.pendingAddIds.has(accountId)) return true;
    if (this.pendingRemoveIds.has(accountId)) return false;
    return !!serverAgentHasAccess;
  }

  rebuildDisplayTrees() {
    const left = this.filterTree(this.fullTree, (node) => {
      return this.agentEffectivelyHasAccess(node.id, node.agentHasAccess) === true;
    });

    const right = this.filterTree(this.fullTree, (node) => {
      const agentHas = this.agentEffectivelyHasAccess(node.id, node.agentHasAccess);
      return node.adminHasAccess === true && agentHas === false;
    });

    this.leftTree = this.decorateForUi(left, "remove");
    this.rightTree = this.decorateForUi(right, "add");
    this.loading = false;
  }

  /**
   * Keep node if predicate matches OR any descendant matches (deep copy)
   */
  filterTree(nodes, predicate) {
    const walk = (list) => {
      const out = [];
      for (const n of list || []) {
        const keptChildren = walk(n.children || []);
        const matches = predicate(n);

        if (matches || keptChildren.length > 0) {
          out.push({
            id: n.id,
            label: n.name,
            agentHasAccess: !!n.agentHasAccess,
            adminHasAccess: !!n.adminHasAccess,
            children: keptChildren
          });
        }
      }
      return out;
    };
    return walk(nodes);
  }

  /**
   * Compute all UI fields directly on nodes (template-friendly).
   * Parents can be actionable (leaf-only NOT required here).
   */
    decorateForUi(nodes, mode) {
        const selectedSet = mode === "add" ? this.selectedToAdd : this.selectedToRemove;

        // enforce "one operation at a time"
        const disableWholeColumn =
            mode === "add" ? this.selectedToRemove.size > 0 : this.selectedToAdd.size > 0;

        const walk = (list) =>
            (list || []).map((n) => {
            const children = walk(n.children || []);

            const effectiveAgentHas = this.agentEffectivelyHasAccess(n.id, n.agentHasAccess);

            // base actionable rules
            let actionable =
                mode === "add"
                ? n.adminHasAccess === true && effectiveAgentHas === false
                : effectiveAgentHas === true;

            const isPrimary = this.agentPrimaryAccountId && n.id === this.agentPrimaryAccountId;

            // star classes:
            // - primary → gold always visible
            // - eligible non-primary → gray but only visible on hover
            let starClass = "";
            if (n.canBePrimary) {
              if (isPrimary) {
                starClass = "primaryStarPrimary primaryStarGold";
              } else {
                starClass = "primaryStarHover primaryStarGray";
              }
            }

            // PRIMARY ACCOUNT RULE:
            // If this is the agent's primary account, it cannot be removed.
            if (mode === "remove" && isPrimary) {
                actionable = false;
            }

            const disabled = disableWholeColumn || !actionable;

            return {
                ...n,
                children,
                actionable,
                disabled,
                checked: selectedSet.has(n.id),

                // for UI icon + sorting
                isPrimary,
                canBePrimary: !!n.canBePrimary,
                starClass
            };
            });

        // ⭐ Sort so primary shows up first at every level
        const sortTree = (list) => {
            const sorted = [...(list || [])].sort((a, b) => {
            if (a.isPrimary && !b.isPrimary) return -1;
            if (!a.isPrimary && b.isPrimary) return 1;
            return (a.label || "").localeCompare(b.label || "");
            });

            sorted.forEach((node) => {
            if (node.children?.length) node.children = sortTree(node.children);
            });

            return sorted;
        };

        return sortTree(walk(nodes));
    }



  handleCheckChange(event) {
    const { id, checked, mode } = event.detail;

    // If user starts selecting in one column, clear the other column selections
    if (checked && mode === "add" && this.selectedToRemove.size > 0) {
      this.selectedToRemove.clear();
    }
    if (checked && mode === "remove" && this.selectedToAdd.size > 0) {
      this.selectedToAdd.clear();
    }

    if (mode === "add") {
      if (checked) this.selectedToAdd.add(id);
      else this.selectedToAdd.delete(id);
    } else if (mode === "remove") {
      if (checked) this.selectedToRemove.add(id);
      else this.selectedToRemove.delete(id);
    }

    this.rebuildDisplayTrees();
  }

  handleMoveAdd() {
    // right -> left (grant access)
    for (const id of this.selectedToAdd) {
      this.pendingAddIds.add(id);
      this.pendingRemoveIds.delete(id);
    }
    this.selectedToAdd.clear();
    this.rebuildDisplayTrees();
  }

  handleMoveRemove() {
    // left -> right (revoke access)
    for (const id of this.selectedToRemove) {
      this.pendingRemoveIds.add(id);
      this.pendingAddIds.delete(id);
    }
    this.selectedToRemove.clear();
    this.rebuildDisplayTrees();
  }

  async handleSave() {
    try {
      const result = await updateAgentAccess({
        agentContactId: this.agentContactId,
        addAccountIds: Array.from(this.pendingAddIds),
        removeAccountIds: Array.from(this.pendingRemoveIds)
      });

      console.log("SAVE RESULT:", result);

      if (result.errors && result.errors.length > 0) {
        this.dispatchEvent(new ShowToastEvent({
          title: 'Some changes could not be saved',
          message: result.errors.join(', '),
          variant: 'error'
        }));
      } else {
        this.dispatchEvent(new ShowToastEvent({
          title: 'Success',
          message: 'Account access updated successfully.',
          variant: 'success'
        }));
      }

      await this.init();
    } catch (e) {
      console.error("Error saving access changes:", e);
      this.dispatchEvent(new ShowToastEvent({
        title: 'Error',
        message: 'An unexpected error occurred while saving.',
        variant: 'error'
      }));
    }
  }

  get cardHeader() {
    return this.agentContactName != undefined ? `${this.manageAccountCardHeaderLabel} ${this.agentContactName}` : this.manageAccountCardHeaderLabel;
  }

  get addMoveDisabled() {
    return this.selectedToAdd.size === 0;
  }

  get removeMoveDisabled() {
    return this.selectedToRemove.size === 0;
  }

  get saveDisabled() {
    return this.pendingAddIds.size === 0 && this.pendingRemoveIds.size === 0;
  }

  get selectedAddIdsArray() {
    return Array.from(this.selectedToAdd);
  }

  get selectedRemoveIdsArray() {
    return Array.from(this.selectedToRemove);
  }

  get hasLeftTree() {
  return Array.isArray(this.leftTree) && this.leftTree.length > 0;
}

  get hasRightTree() {
    return Array.isArray(this.rightTree) && this.rightTree.length > 0;
  }

  searchFilter(event) {
    const term = event?.target?.value ?? '';
    const name = event?.target?.name ?? 'add';
    if (name == 'add') {
      this.addSearchTerm = term;
    } else if (name == 'remove') {
      this.removeSearchTerm = term;
    }

    // Clear any pending run
    if (this.searchTimeoutId) {
        clearTimeout(this.searchTimeoutId);
    }

    this.searchTimeoutId = setTimeout(() => {
      Promise.resolve().then(() => {
        const tree = this.template.querySelector(`c-access-tree[data-mode="${name}"]`);
        if (!tree || term.length < this.MIN_SEARCH_CHARS) return;
        try {
          tree.applySearch(term);
        } catch (e) {
          // This will often show the REAL error instead of the generic popup
          // eslint-disable-next-line no-console
          console.error('Error calling applySearch on accessTree:', e);
        }
      });
    }, this.SEARCH_DEBOUNCE_MS);

  }

}