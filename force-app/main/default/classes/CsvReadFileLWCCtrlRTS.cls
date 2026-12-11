public with sharing class CsvReadFileLWCCtrlRTS {
    @AuraEnabled
    public static List<Case_item__c> createCaseItems(id parentId, String data){
        system.debug('parentId == ' + parentId);
        Integer descSize = 30; //===Added SDS-2711 error when desc > 30 chars
        list<Case_Item__C> ciInsertList = new list<Case_Item__C>();
        //data is sent back from lwc
        List<Object> lineData = (List<Object>)  JSON.deserializeUntyped(data);
       /*
            FROM LWC
      { label: 'Item Name', fieldName: 'ItemName' }, 
        { label: 'Description', fieldName: 'Description' }, 
        { label: 'Qty', fieldName: 'Qty'},
        { label: 'Program Price', fieldName: 'ProgramPrc'},
        { label: 'Exception Price', fieldName: 'ExceptionPrc'},
        { label: 'Price Change', fieldName: 'PriceChange'},
        { label: 'Total $ Impact', fieldName: 'TotalImpact'},
        
            */
        id CaseitemRecordTypeId = Schema.SObjectType.Case_Item__C.getRecordTypeInfosByDeveloperName().get('Return_to_Stock_Case_Item').getRecordTypeId();
        for (Object ln : lineData) {
            Map<String,Object> lnObj = (Map <String, Object>) ln;

            String itemName = (String) lnObj.get('ItemName');
            Integer qty = (Integer) lnObj.get('Qty');
            Decimal prc = (Decimal)lnObj.get('ProgramPrc');
            Decimal exceptionPrice = (Decimal)lnObj.get('ExceptionPrc');
            String description =  (String) lnObj.get('Description');
            String lineType = (String) lnObj.get('LineType');

            Case_Item__C ciObj = new Case_Item__C();
            ciObj.case__c = parentId;
            ciObj.Item__c = itemName; // 

            ciObj.Item_Description__c = description.left(descSize); //===SDS-2177 to truncate desc size.
            ciObj.Quantity__c =  qty;
            ciObj.Program_Price__c = prc;
            if (lineType.equals('pe')){
                ciObj.Exception_Price__c = exceptionPrice;
            }
           
            ciObj.Line_Type__c = lineType;
         //priceChange and TotalImpact are calculated Fields
          ciObj.RecordTypeId = CaseitemRecordTypeId;
            ciInsertList.add(ciObj);

         }
         
       
        try {
            if(!ciInsertList.isEmpty()) {
                insert ciInsertList;
            }
        } catch (Exception e) {
            System.debug('in CsvReadFileLWCCtrl.createCaseItems.catch ' + e.getMessage());
            throw new AuraHandledException(e.getMessage());
        }
        return ciInsertList;
    }

   
    @AuraEnabled
    public static List<Case_item__c> createCaseItemsSeed(id parentId, String data){
        system.debug('parentId == ' + parentId);
        Integer descSize = 30; //===Added SDS-2711 error when desc > 30 chars
        list<Case_Item__C> ciInsertList = new list<Case_Item__C>();
        //data is sent back from lwc
        List<Object> lineData = (List<Object>)  JSON.deserializeUntyped(data);
        system.debug('data: ' + data);
       /*
            FROM LWC
      { label: 'Item Name', fieldName: 'ItemName' }, 
        { label: 'Description', fieldName: 'Description' }, 
        { label: 'Qty', fieldName: 'Qty'},
        { label: 'Program Price', fieldName: 'ProgramPrc'},
        { label: 'Exception Price', fieldName: 'ExceptionPrc'},
        { label: 'Price Change', fieldName: 'PriceChange'},
        { label: 'Total $ Impact', fieldName: 'TotalImpact'},
        
            */
        id CaseitemRecordTypeId = Schema.SObjectType.Case_Item__C.getRecordTypeInfosByDeveloperName().get('Case_Item_Default').getRecordTypeId();
        for (Object ln : lineData) {
            Map<String,Object> lnObj = (Map <String, Object>) ln;

            String itemName = (String) lnObj.get('ItemName');
            Integer qty = (Integer) lnObj.get('Qty');
            Decimal prc = (Decimal)lnObj.get('ProgramPrc');
            Decimal exceptionPrice = (Decimal)lnObj.get('ExceptionPrc');
            String description =  (String) lnObj.get('Description');
            String lineType = (String) lnObj.get('LineType');

            Case_Item__C ciObj = new Case_Item__C();
            ciObj.case__c = parentId;
            ciObj.Item__c = itemName; // 

            ciObj.Item_Description__c = description.left(descSize); //===SDS-2177 to truncate desc size.
            ciObj.Quantity__c =  qty;
            ciObj.MSRP__c = prc;
            ciObj.Dealer_Cost__c = exceptionPrice;
           
            ciObj.Line_Type__c = 'Seed';
         //priceChange and TotalImpact are calculated Fields
          ciObj.RecordTypeId = CaseitemRecordTypeId;
            ciInsertList.add(ciObj);

         }
         
       
        try {
            if(!ciInsertList.isEmpty()) {
                insert ciInsertList;
            }
        } catch (Exception e) {
            System.debug('in CsvReadFileLWCCtrl.createCaseItems.catch ' + e.getMessage());
            throw new AuraHandledException(e.getMessage());
        }
        return ciInsertList;
    }
   
    
    @AuraEnabled
    public static List<Map<string,object>> csvReadFileRAPO(Id contentDocumentId, id parentId,Integer startRow, String lineType){
        try {
            return CsvReadFileLWCCtrlRTS.csvReadFile(contentDocumentId, parentId, startRow,false,lineType);
        }catch(AuraHandledException ahe){
            throw ahe;
        } catch (Exception e) {
            throw new AuraHandledException(e.getMessage());
        }
    }
    @AuraEnabled
    public static  List<Map<string,object>> csvReadFilePrExc(Id contentDocumentId, id parentId,Integer startRow){
        try {
            return CsvReadFileLWCCtrlRTS.csvReadFile(contentDocumentId, parentId, startRow, true,'pe');
        }catch(AuraHandledException ahe){
            String msg = ahe.getMessage();
          
            throw ahe;
        } catch (Exception e) {
            throw new AuraHandledException(e.getMessage());
        }
    }
    @AuraEnabled
    public static List<Map<string,object>> csvReadFile(Id contentDocumentId, id parentId,Integer startRow, Boolean isPriceException,String lineType){
        system.debug('parentId == ' + parentId);
        Integer minColumnCount = ( isPriceException)  ? 5 : 4;
        list<Map<string,object>> ciInsertList = new list<Map<string,object>>();
        String errorMsg = '';
        Integer theStartRow = 0; //set by checkbox
        List<String> csvRowData = null;//will be populated below
        Integer processedRowCount = 0 ; //will be used to identify which record was a problem.
        try{
            if(contentDocumentId != null) {
            
                // Fetch File Data based on the basic of document id 
                ContentVersion contentVersionObj = [SELECT Id, VersionData FROM ContentVersion WHERE ContentDocumentId =:contentDocumentId];
                // split the file data
                list<String> csvRecordsList = contentVersionObj.VersionData.toString().split('\n');
                if (startRow < 0  || startRow > csvRecordsList.size()){
                    theStartRow = 0;
                }else{
                    theStartRow = startRow;
                }
                id parentCaseId = parentId;
               
                Boolean throwException = false;
                for(Integer i = theStartRow; i < csvRecordsList.size(); i++){
                    processedRowCount += 1;
                    //have to scrub in case a column has a comma embedded in quotes
                    Boolean inQuote = false;
                    String scrubbedStr = '';
                    for ( Integer j = 0 ; j < csvRecordsList[i].length();j++){
                        String ch = csvRecordsList[i].mid(j,1);
                        if(ch == '"'){
                            //toggle inQuote bool value
                            inQuote = !inQuote;
                        }else if (ch == ',' && inQuote){
                            //skip if a comma in a quote
                        }else{
                            scrubbedStr += ch;
                        }
                        
                    }

                    csvRowData = scrubbedStr.split(',');
                    if (csvRowData.size() < minColumnCount ){
                        errorMsg = 'Too few columns in CSV file';
                        throwException = true;
                    }
                    for ( Integer z = 0; z < csvRowData.size();z++){
                        String val = csvRowData[z];
                        if (val.endsWith('\r')){
                            csvRowData[z].remove('\r');
                        }
                    }
                    String qtystr = csvRowData[2].trim().replaceAll('[^0-9.]', '');
                    //regex to remove all non numeric data, then if string is empty it's not a number
                    String strProgramPr = csvRowData[3].trim().replaceAll('[^0-9.]', '');
                    Integer qty = 0;
                    Decimal programPrc = 0;
                    Decimal exceptionPrice = 0 ;
                    Decimal priceChange = 0;
                    Decimal totalImpact = 0;
                    if (String.isEmpty(qtystr)){
                        errorMsg += 'Quantity Value not a number; ';
                        throwException = true;
                    }else{
                        qty = Integer.valueOf(qtystr);
                     
                    }
                    if(String.isEmpty(strProgramPr)){
                        errorMsg += 'Program Price not a number; ';
                        throwException = true;
                     
                    }else{
                        programPrc = Decimal.valueOf(strProgramPr);
                    }

                    if (isPriceException){
                        String strExceptionPrice = csvRowData[4].trim().replaceAll('[^0-9.]', '');
                  
                        if (String.isEmpty(strExceptionPrice)){
                            errorMsg += 'Exception Price not a number; ';
                            throwException = true;
                         
                           }else{
                            exceptionPrice = Decimal.valueOf(strExceptionPrice);
                           }
                           
                           priceChange = programPrc - exceptionPrice;
                           totalImpact = qty * priceChange;
                    }else{
                        //po and ra
                        totalImpact = qty * programPrc;
                    }
                   
                   if (throwException){
                    system.debug('in throwException if block, errorMsg == ' + errorMsg);
                        errorMsg = 'Error in row ' + processedRowCount + ' ' + errorMsg;
                        throw  new AuraHandledException(errorMsg);
                   }
                
                    Map<String,Object> ciMap = new Map<string,object>();
     
                    ciMap.put('ItemName', csvRowData[0].trim());
                    ciMap.put('Description', csvRowData[1].trim());
                    ciMap.put('Qty',qty);
                    ciMap.put('ProgramPrc', programPrc);
                    if (isPriceException){
                        ciMap.put('ExceptionPrc', exceptionPrice);
                        ciMap.put('PriceChange', priceChange);
                     
                    }
                 
                    ciMap.put('TotalImpact',totalImpact);
                    ciMap.put('LineType', lineType);
                    
                    System.debug('csvRowData====> '+csvRowData);
                    ciInsertList.add(ciMap);
                }
    
            }     
        }catch(Exception e){
            String msg = (errorMsg == null || errorMsg.length() == 0 ) ? e.getMessage() : errorMsg;
            throw new AuraHandledException(msg);
        }
       
        return ciInsertList;
    }   
    @AuraEnabled
    public static Boolean deleteCaseItems(Id caseId,String lineType){
        try {
            List<Case_Item__c> ciList = [select id from case_item__c where case__c = :caseId AND Line_Type__c = :lineType];
            delete ciList;
            return true;
        } catch (Exception e) {
            throw new AuraHandledException(e.getMessage());
        }
    }
}