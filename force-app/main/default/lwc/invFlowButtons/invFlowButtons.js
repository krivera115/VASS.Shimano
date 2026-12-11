import { LightningElement , api} from 'lwc';
import {  FlowNavigationNextEvent,FlowNavigationFinishEvent } from 'lightning/flowSupport';

export default class InvFlowButtons extends LightningElement {
    @api availableActions = [];
    @api btnLbl = "Next";
    @api handleGoNext() {
        // check if NEXT is allowed on this screen
        if (this.availableActions.find(action => action === 'NEXT')) {
            // navigate to the next screen
            const navigateNextEvent = new FlowNavigationNextEvent();
            this.dispatchEvent(navigateNextEvent);
        }else if (this.availableActions.find(action => action === 'FINISH')) {
            // navigate to the next screen
            const navigateFinishEvent = new FlowNavigationFinishEvent();
            this.dispatchEvent(navigateFinishEvent);

        }
    }
}