import { LightningElement, track, wire, api } from 'lwc';
import getLineItems from '@salesforce/apex/InventoryController.getLineItems';
import getProduct from '@salesforce/apex/InventoryController.getProduct';

import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { 
    createRecord,
    updateRecord,
    deleteRecord,
    getFieldValue } from 'lightning/uiRecordApi';
/** Use Apex to fetch related records. */
import { refreshApex} from '@salesforce/apex';
import INVENTORY_OBJECT from '@salesforce/schema/Inventory__c';
import INVENTORY_LINE_ITEM_OBJECT from '@salesforce/schema/Inventory_Line_Item__c';
import NAME_FIELD from '@salesforce/schema/Inventory__c.Name';
import ACCOUNT_FIELD from '@salesforce/schema/Inventory__c.Account__c';
import LI_ID_FIELD from '@salesforce/schema/Inventory_Line_Item__c.Id';
import LI_NAME_FIELD from '@salesforce/schema/Inventory_Line_Item__c.Name';
import LI_QUANTITY_FIELD from '@salesforce/schema/Inventory_Line_Item__c.Quantity__c';
import LI_DESCRIPTION_FIELD from '@salesforce/schema/Inventory_Line_Item__c.Description_1__c';
import LI_INVENTORY_FIELD from '@salesforce/schema/Inventory_Line_Item__c.Inventory__c';
import LI_PRODUCT_FIELD from '@salesforce/schema/Inventory_Line_Item__c.Product__c';
import LI_UPC_FIELD from '@salesforce/schema/Inventory_Line_Item__c.UPC__c';


class queue{
    elements = [];
 
    enqueue(e){
        this.elements.push(e);
    }
    dequeue(){
        var retVal ;
        if (this.elements.length > 0) {
            retVal= this.elements.shift();
        }else{
            retVal = undefined;
        }
        return retVal;
        
    }
    length(){
        return this.elements.length;
    }
    isEmpty(){
        return this.elements.length ===0;
    }
    peek(){
        return !this.isEmpty() ? this.elements[0] : undefined;
    }
}


export default class Inventory extends LightningElement {
    @api recordId;
    @track txtUpc = '';
    @api accountId;
    @api inventoryId;
    @api queryingSF = false;
    @api name = '';
    @track error;
    @track inventoryLineItems;
    @track queuedRequests;
    @track dbg;
    newLineItem;
    queryQueue = new queue();
    product;
    qtyMap; //will hold current qty of each li so we can backout if an update fails
    changeLIid;
    clearUPC = false;
    refreshtheApex = false;
    handelDoneEventListenerAdded = false;
    myWaiting = false;

    wiredLineItems;
    @wire(getLineItems,{InventoryId : '$recordId'  })
    wiredGetLineItems(value){
        this.inventoryId = this.recordId;
        this.inventoryLineItems = undefined;
        if (value.error){
            this.error = value.error;
            // eslint-disable-next-line no-console
            console.log("Error getting line items"); 
            // eslint-disable-next-line no-console
            console.log(value.error); 
            
        }else if(value.data){
            this.wiredLineItems = value;
            // eslint-disable-next-line no-console
            console.log("wiredGetLineItems promise else if value.data"); 
            // eslint-disable-next-line no-console
            console.log(JSON.parse(JSON.stringify(value))); 
                // eslint-disable-next-line no-console
            console.log("Value.data is true"); 
                if (Array.isArray(value.data) && value.data.length > 0){                   
                    this.createLineItemsFromWire(value.data);
                }else{
                    if (this.refreshtheApex === false){
                        this.refreshtheApex = true;
                        refreshApex(this.wiredLineItems);        
                    }
                }
        }
    }


    handleNameChange(event) {
        this.name = event.target.value;
    }

    updateQtyMap(theKey, theValue){
        if (this.qtyMap === undefined){
            this.qtyMap = new Map();
        }
        this.qtyMap.set(theKey,theValue);
    }
    clearQtyMap(){
        if (this.qtyMap === undefined){
            this.qtyMap = new Map();
        }else{
            this.qtyMap.clear();
        }
    }

    createInventory(){
        const fields = {};
        fields[NAME_FIELD.fieldApiName] = this.name;
        fields[ACCOUNT_FIELD.fieldApiName] = this.recordId;
        const recordInput = {apiName: INVENTORY_OBJECT.objectApiName,fields};
        createRecord(recordInput)
        .then(inventory => {
            // eslint-disable-next-line no-console
            console.log("In createInventory-promise then"); 
              // eslint-disable-next-line no-console
              console.log(JSON.parse(JSON.stringify(inventory))); 
            this.inventoryId = inventory.id;
            //TODO: probable issue with next line
            this.accountId = getFieldValue(inventory,ACCOUNT_FIELD);
            this.dispatchEvent(
                new ShowToastEvent({
                title: 'Success',
                message: 'Inventory created',
                variant: 'success'
                })
            );
        })
        .catch(error => {
            //message may not be what we expect
           
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Error creating record',
                    message: this.getErrorMessage(error),
                    variant: 'error'
                })
            );
        });
        
    }


     handleUpcChange(event) {
        this.txtUpc = event.target.value;
        //check if ends with cr or lf then strip and enqueu event
        //remove crlf before enqueuing request
        // if (this.txtUpc.endsWith('\\r')){
        //     this.dbg = "cr entered"
        //     //remove and enqueue
        //     this.txtUpc.replace('\\r','');
        //     this.enqueueQuery();   
        // }
    }
    handleUpcKeyUp(event){
        if (event.keyCode === 13) {
            // Cancel the default action, if needed
            event.preventDefault();
            this.enqueueQuery();
       }
    }
    handleUpcKeyDown(event){
        if (event.keyCode === 13) {
            // Cancel the default action, if needed
           this.txtUpc = event.target.value;
            //now should clear so we don't have any latency
            this.clearUPC = true;
            this.clearUPCField();
            event.preventDefault();
            this.enqueueQuery();
       }
    }
    handleLookupClicked(event){
        this.txtUpc = this.getUPCValue();
        this.clearUPC = true;
        this.clearUPCField();
        event.preventDefault();
        this.enqueueQuery();
   }
   handleClearClicked(event){
    this.txtUpc = "";
    this.clearUPC = true;
    this.clearUPCField();
   }
    enqueueQuery(){
        //only enqueue if some value ther
         // eslint-disable-next-line no-console
       console.log("in enqueueQuery");
     
   if  (this.handelDoneEventListenerAdded === false){
        this.addEventListener("querydone",this.handleQueryDone);
        this.handelDoneEventListenerAdded = true;
    }
      
        if(this.txtUpc !== undefined){
            this.txtUpc = this.txtUpc.trim();
            if (this.txtUpc !== ""){
                this.queryQueue.enqueue(this.txtUpc);
                //do lookup
                this.lookupUPC();
            }
        }        
    }

    fireQueryDone(){
        // eslint-disable-next-line no-console
        console.log("In fireQueryDone");
        this.handleQueryDone(null);
      // const event = new CustomEvent('querydone', {bubbles:false});
       
        //this.dispatchEvent(event);

    }
    handleQueryDone(event){
         // eslint-disable-next-line no-console
         console.log("In handleQueryDone");
       // event.preventDefault();
        //now remove the event listener
        // eslint-disable-next-line no-console
       // console.log("removing eventListener");
       // this.removeEventListener('querydone',this.handleQueryDone);
        this.myWaiting = false;
        this.lookupUPC();
    }
   
    lookupUPC(){
        //load this.txtUPC to queue

        this.product = undefined;
        this.queryingSF = true;
       // eslint-disable-next-line no-console
       console.log("In lookupUPC queue this.myWaiting == " + this.myWaiting);
       // eslint-disable-next-line no-console
       console.log("queryQueue.length == " + this.queryQueue.length());
       if (this.myWaiting){
            // eslint-disable-next-line no-console
            console.log("In lookupPUC queue this.myWaiting == " + this.myWaiting);
            return;
       }
     
       let theUPC = this.queryQueue.dequeue();
       if (theUPC !== undefined) {
           // eslint-disable-next-line no-console
           console.log("in lookupUPC setting this.myWaiting = true");
            this.myWaiting = true;
            getProduct({UPC: theUPC})
            .then(result => {
                this.queryingSF = false;
                //if we get a result, but it's an empty array we didn't have error, just couldn't find product
                if (Array.isArray(result) ){
                    
                    if (result.length> 0){
                        // found item, set first element to product
                        this.product = result[0];
                    }else{
                        //empty array, didn't find product
                        //reset stuff before showing toast
                        this.clearUPC = true;
                        this.handleFocusOnUPC(undefined);
                        this.fireQueryDone();
                        this.dispatchEvent(
                            new ShowToastEvent({
                                title: 'Item not found',
                                message: 'Unable to locate ' + this.txtUpc
                            })
                        );

                        return;   
                    }
                }else{
                    //not array, what??
                    //should ckeck if empty 
                    this.product = result; 
                }
                //now that we have the newLineItem, try and find it in the lineItem data and insert in top of list
                if (this.product !== undefined){
                    this.updateDataObject(this.product);
                    //this.updateDatqObject will call a promise, so don't stop myWaiting here, but there    
                }
                //set dequeued item from queue and if 
                this.error = undefined;
                //now we can clear upc and refocus
                this.clearUPC = true;
                this.handleFocusOnUPC(undefined);
            })
            .catch(error => {
                this.queryingSF = false;
                this.error = error;
                //this.newLineItem = undefined;
                let theMsg = this.getErrorMessage(error);
                    // eslint-disable-next-line no-console
                    console.log(theMsg);
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Error querying for product record',
                        message: theMsg,
                        variant: 'error'
                    })
                );
                this.clearUPC = true;
                this.handleFocusOnUPC(undefined);
                this.fireQueryDone();
            });
            }else{
                //cleanup
                this.queryingSF = false;
            }
    }

    createLineItem(product){
        // build new Inventory_Line_Item__c record
        // eslint-disable-next-line no-console
        console.log("In createLineItem-product");
        // eslint-disable-next-line no-console
        console.log(JSON.parse(JSON.stringify(product)));
     
        const fields = {};
        fields[LI_INVENTORY_FIELD.fieldApiName] = this.inventoryId; 
        fields[LI_PRODUCT_FIELD.fieldApiName] = product.Id;
        fields[LI_NAME_FIELD.fieldApiName] = product.Name;
        fields[LI_QUANTITY_FIELD.fieldApiName] = 1;
        //may not write this field. look for way to display using product's value??
        fields[LI_DESCRIPTION_FIELD.fieldApiName] = product.Description_1__c;
        fields[LI_UPC_FIELD.fieldApiName] = product.UPC__c;
     // eslint-disable-next-line no-console
     console.log("In createLineItem--fields");
     // eslint-disable-next-line no-console
     console.log(JSON.parse(JSON.stringify(fields)));
     
     // eslint-disable-next-line no-console
     console.log("In createLineItem-before recordInput"); 
        // create Inventory_Line_Item__c record on server
        const recordInput = {
            apiName: INVENTORY_LINE_ITEM_OBJECT.objectApiName,
        fields
        };
// eslint-disable-next-line no-console
console.log("In createLineItem-before createRecord"); 
        createRecord(recordInput)
            .then( invLineItem => {
                //add to list
                 // eslint-disable-next-line no-console
            console.log("In createLineItem-promise then"); 
            // eslint-disable-next-line no-console
            console.log(JSON.parse(JSON.stringify(invLineItem))); 
               this.updateThisLineItemFromInvLIObj(invLineItem);
                if (this.inventoryLineItems === undefined){
                    //create
                    this.inventoryLineItems = new Array(1);
                    this.inventoryLineItems[0] = this.newLineItem;
                }   else{
                    //insert at top
                    // eslint-disable-next-line no-console
                    console.log("In createLineItem-promise then before unshift"); 
                    this.inventoryLineItems.unshift(this.newLineItem);
                }         
                   // eslint-disable-next-line no-console
            console.log("In createLineItem-promise then this.inventoryLineItems"); 
                // eslint-disable-next-line no-console
            console.log(JSON.parse(JSON.stringify(this.inventoryLineItems))) ;
            this.fireQueryDone();
            })
            .catch(e => {
               //  this.newLineItem = undefined;
               this.fireQueryDone();
                this.dispatchEvent(
                    new ShowToastEvent({
                        title: 'Error creating line item',
                        message: this.getErrorMessage(e),
                        variant: 'error'
                    })
                );
            });
    }

    createLineItemsFromWire(data){
        let theLIArray = data.slice();
       //now copy theLIArray and assign to this.inventoryLineItems
       var i = 0;
       let newAry = new Array();
        this.clearQtyMap(); //map used to track qty of items for possible rollback

 // id,Name,Description_1__c, Product__c, Product__r.Name,Product__r.Description_1__c,Quantity__c
      
       for (i = 0; i < theLIArray.length; i++){
            const tmpLI = {};
            tmpLI.id = theLIArray[i].Id;
            tmpLI.Name = theLIArray[i].Name;
            tmpLI.Description_1__c = theLIArray[i].Description_1__c;
            tmpLI.Quantity__c = theLIArray[i].Quantity__c;
            tmpLI.Product__c = theLIArray[i].Product__c;
            newAry.push(tmpLI);
            //used for possible rollback
            this.updateQtyMap(tmpLI.id,tmpLI.Quantity__c);
       }

        this.inventoryLineItems = newAry;
    }

    updateLineItem(theLineItem,oldValueIndex){
        //LI_ID_FIELD
         // Create the recordInput object
        // eslint-disable-next-line no-console
        console.log("In updateLineItem-theLineItem"); 
        // eslint-disable-next-line no-console
        console.log(theLineItem);


         const fields = {};
         fields[LI_ID_FIELD.fieldApiName] = theLineItem.id;
        // fields[LI_INVENTORY_FIELD.fieldApiName] = this.inventoryId;
         fields[LI_QUANTITY_FIELD.fieldApiName] = theLineItem.Quantity__c;

         const recordInput = { fields };
        // eslint-disable-next-line no-console
            console.log("In updateLineItem-recordInput"); 
          // eslint-disable-next-line no-console
          console.log(recordInput);

         updateRecord(recordInput)
             .then( invLineItem => {
                 //don't have to show toast, 
                 //insert to array
                //double make sure about inventoryLineitems
                if (this.inventoryLineItems !== undefined){
                    this.updateThisLineItemFromInvLIObj(invLineItem);
                    let liArray = Array.from(this.inventoryLineItems);
                    let theIndex = oldValueIndex;
                    let removed = liArray.splice(theIndex,1); //remove one element
                    //then stick new element at top
                    if (removed.length === 1){
                        //succeess, now insert
                        // eslint-disable-next-line no-console
                     console.log("In updateLineItem-promise then before liArray.unshift"); 
                        liArray.unshift(this.newLineItem);
                        //now reassign to @tracked inventoryLineItems so we refresh template
                        this.inventoryLineItems = Array.from(liArray); 
                    }
                    // eslint-disable-next-line no-console
                     console.log("In updateLineItem-promise then this.inventoryLineItems"); 
                     // eslint-disable-next-line no-console
                    console.log(JSON.parse(JSON.stringify(this.inventoryLineItems))) ;
                }                            
                this.fireQueryDone();
             })        
             .catch(error => {
                this.fireQueryDone();
                 this.dispatchEvent(
                     new ShowToastEvent({
                         title: 'Error updating Line Item record',
                         message: this.getErrorMessage(error),
                         variant: 'error'
                     })
                 );
             });
    }


    
    updateThisLineItemFromInvLIObj(invLineItem){
        const theFieldValues = {};
        // import LI_ID_FIELD from '@salesforce/schema/Inventory_Line_Item__c.id';
        // import LI_NAME_FIELD from '@salesforce/schema/Inventory_Line_Item__c.Name';
        // import LI_QUANTITY_FIELD from '@salesforce/schema/Inventory_Line_Item__c.Quantity__c';
        // import LI_DESCRIPTION_FIELD from '@salesforce/schema/Inventory_Line_Item__c.Description_1__c';
        // import LI_INVENTORY_FIELD from '@salesforce/schema/Inventory_Line_Item__c.Inventory__c';
        // import LI_PRODUCT_FIELD from '@salesforce/schema/Inventory_Line_Item__c.Product__c';
        // import LI_UPC_FIELD from '@salesforce/schema/Inventory_Line_Item__c.UPC__c';
        theFieldValues.Name = getFieldValue(invLineItem,LI_NAME_FIELD); 
        theFieldValues.Description_1__c = getFieldValue(invLineItem,LI_DESCRIPTION_FIELD);
        theFieldValues.Quantity__c = getFieldValue(invLineItem,LI_QUANTITY_FIELD);
        //note: id is not part of the fields collection
        theFieldValues.id = invLineItem.id; //getFieldValue(invLineItem, LI_ID_FIELD);
        theFieldValues.Product__c = getFieldValue(invLineItem,LI_PRODUCT_FIELD);
        this.newLineItem = theFieldValues;
        this.updateQtyMap(theFieldValues.id,theFieldValues.Quantity__c);

        // eslint-disable-next-line no-console
        console.log("In updatethislineitemFromInvLIOBJ");
        // eslint-disable-next-line no-console
        console.log(this.newLineItem);        
        
    }
    updateDataObject(theProduct){
        //will search array of line items for new line item, if not foudn, will insert in top or creeate array if undefined
        //if found will remove from array and then insert new at top
        //this.product     

        var liArray;
        var updatedLI;
        
        //if we have no inventoryLineItems, there's nothing to check, so create
        if (this.inventoryLineItems === undefined){
            this.createLineItem(theProduct); //sets this.newLineItem           
        }else{ 
           
            //does line already exist? if so, update, else create
            liArray = Array.from(this.inventoryLineItems);
            let theIndex = liArray.findIndex(this.findNewLineItem,this);
            
           if (theIndex > -1){
               //found, update
               updatedLI = liArray[theIndex];  
               updatedLI.Quantity__c ++;
               this.updateLineItem(updatedLI,theIndex); //if successful, then will update inventoryLineItems 
           }else{
               //not there, create
               this.createLineItem(theProduct);
           }
       
        }
      

       
    }

    updateLIQty(id, qty){
        //first find the line item
        this.changeLIid = id;
            // eslint-disable-next-line no-console
            console.log("in updateLIQty");
            // eslint-disable-next-line no-console
            console.log(this.inventoryLineItems);
        
        let itemIndex = this.inventoryLineItems.findIndex(this.findLIBySFID,this);
        let li = this.inventoryLineItems[itemIndex];
         //then update qty
         if (li !== undefined){
            li.Quantity__c = qty; //will this trigger a refresh??
         }
        
       
        //should trigger  refresh
    }

    findLIBySFID(theLineItem){
        return theLineItem.id === this.changeLIid;
    }
    
    findNewLineItem(theLineItem){ 
        return theLineItem.Product__c === this.product.Id;
    }





getUPCValue(){
    let inp=this.template.querySelector("lightning-input");
    //olny reason works is it's the only input in template...
    if (inp !== undefined || inp !== null){
        if (inp.name === "upc"){
            
               return inp.value;
              
        }
    }       

}
/** Handle event to put focus back in UPC field */
handleFocusOnUPC(evt){
   
    if (evt === undefined){
        //do something to get rid of pesky errors
    }
    
    let inp=this.template.querySelector("lightning-input");
    if (inp !== undefined || inp !== null){
        if (inp.name === "upc"){
            inp.focus();
            if (this.clearUPC === true){
                inp.value = "";
                this.clearUPC = false;
            }
        }       
    }else{
        // eslint-disable-next-line no-console
        console.log("In handleFocusOnUPC inp not !== undefiled or not !== null"); 
    }
        
}
clearUPCField(){
    let inp=this.template.querySelector("lightning-input");
    if (inp !== undefined || inp !== null){
        if (inp.name === "upc"){
            inp.focus();
            if (this.clearUPC === true){
                inp.value = "";
                this.clearUPC = false;
            }
        }       
    }
}

/** Handles event to change Inventory_Line_Item__c details. */
handleInventoryItemChange(evt) {
    const inventoryItemChanges = evt.detail;

    
   const fields = {};
   fields[LI_ID_FIELD.fieldApiName] = inventoryItemChanges.id;
   fields[LI_QUANTITY_FIELD.fieldApiName] = inventoryItemChanges.qty;

   const recordInput = { fields }
   
    updateRecord(recordInput)
        .then(() => {
            // if there were triggers/etc that invalidate the Apex result then we'd refresh it
            // return refreshApex(this.wiredOrderItems);
            this.updateQtyMap(inventoryItemChanges.id,inventoryItemChanges.qty);
            //have to update item in underlying data object
            this.updateLIQty(inventoryItemChanges.id,inventoryItemChanges.qty);
        })
        .catch(e => {
              // error updating server so rollback to previous data
            //rollback qty in map and object
            //update the lineitem qty
            let theQty = this.qtyMap.get(inventoryItemChanges.id);
            this.updateLIQty(inventoryItemChanges.id,theQty);
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Error updating inventory item',
                    message: this.getErrorMessage(e),
                    variant: 'error'
                })
            );
        });
        //debug
            // eslint-disable-next-line no-console
            console.log("In handelnventoryitemChange, this.inventoryLineItems");
            // eslint-disable-next-line no-console
           console.log(this.inventoryLineItems);
        
}

/** Handles event to delete Order_Item__c. */
handleInventoryItemDelete(evt) {
    const id = evt.detail.id;
    //dobn't make change on client until we hear back from server...
    // delete Inventory_line_item__c SObject on the server
    deleteRecord(id)
        .then(() => {
            // if there were triggers/etc that invalidate the Apex result then we'd refresh it
            // return refreshApex(this.wired...);
            //filter out item after success
            const newDataSource = this.inventoryLineItems.filter(
                li =>li.id !== id
            );
            this.inventoryLineItems = newDataSource;
        })
        .catch(e => {
            // error updating server so rollback to previous data
            //this.setOrderItems(previousOrderItems);
            this.dispatchEvent(
                new ShowToastEvent({
                    title: 'Error deleting inventory item',
                    message: this.getErrorMessage(e),
                    variant: 'error'
                })
            );
        });
}
    
    getErrorMessage(error){
        let theMsg = "";

        if (error.body === undefined){
            //
            theMsg = error.toString();
        }else if(error.body.message === undefined){
            theMsg = error.body;
        }else{
            theMsg = error.body.message;
        }
        return theMsg;
}
}