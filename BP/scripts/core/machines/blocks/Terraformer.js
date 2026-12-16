import { system, world, BlockVolume, BlockPermutation } from "@minecraft/server";
import { load_machine_data, save_machine_data } from "../../../api/utils"
import { charge_from_battery, charge_from_machine } from "../../matter/electricity";

const BatterySlot = 1

const terraformable_blocks = [
    "cosmos:moon_turf", "cosmos:mars_fine_regolith"
]

function* search_blocks(machine, radius, iterator, doGrass, doTrees){
    let terraformables = [];
    let grass_blocks = [];

    for(let block of iterator){
        let {x, y, z} = block;
        block = machine.dimension.getBlock(block); 

        if((x - machine.location.x) ** 2 + (y - machine.location.y) ** 2 + (z - machine.location.z) ** 2 < Math.ceil(radius) ** 2){
            if(doGrass && !block.isAir && terraformable_blocks.includes(block.typeId)) terraformables.push(block.location);
            else if(doTrees && !block.isAir && block.typeId == "minecraft:grass_block" && block.above().isAir){
                grass_blocks.push(block.location);
            }
        }
        yield;
    }

    terraformers.delete(JSON.stringify(machine.location));
    if(terraformables.length + grass_blocks.length > 0){
        terraformers.set(JSON.stringify(machine.location), {terraformables, grass_blocks});
    }
} 

let terraformers = new Map();

const data = {
    energy: {input: "right", capacity: 16000, maxInput: 25, rate: 10},
    //has_entity: true,
    onPlace(block){
        terraformers.delete(JSON.stringify(block.location));
    },
    onTick(block, ui_opened) {
        let terraformer = block;
        const visible_button = terraformer.getComponent("minecraft:dynamic_properties").get('visible_button')
        const container = terraformer.getComponent('minecraft:inventory').container;

        let dm = block.getComponent("minecraft:dynamic_properties");

        /*
        let entity = dm.get("entity_id");
        entity = entity ? world.getEntity(entity): undefined;
        if(!entity || !entity.isValid){
            entity = block.dimension.spawnEntity(block.typeId, block.bottomCenter());
            dm.set("entity_id", entity.id);
        }*/

        const variables = load_machine_data(terraformer);
        let energy = variables.energy || 0;
        // Energy management
        energy = charge_from_machine(terraformer, energy);
        energy = charge_from_battery(terraformer, energy, BatterySlot);

        let trees = variables.trees || [];

        let terraformer_info = terraformers.get(JSON.stringify(block.location));

        let terraformables = terraformer_info?.terraformables ?? [];
        let grass_blocks = terraformer_info?.grass_blocks ?? [];

        let bubble_radius = variables.bubble_radius || 15;

        if(!(system.currentTick % 60)){ 
            let {x, y, z} = terraformer.location;
            let volume = new BlockVolume({x: x + bubble_radius, y: y + bubble_radius, z: z + bubble_radius}, {x: x - bubble_radius, y: y - bubble_radius, z: z - bubble_radius});
            //avoiding chunk unloaded error in a the log
            try {
                let iterator = block.dimension.getBlocks(volume, { includeTypes: [...terraformable_blocks, "minecraft:grass_block"] }).getBlockLocationIterator();
                system.runJob(search_blocks(block, bubble_radius, iterator, true, true));
            }catch(undefined){}

        }

        if(!(system.currentTick % 15) && terraformables.length > 0){ 
            let random_index = Math.round(Math.random() * (terraformables.length - 1));
            let random_vec = terraformables[random_index];
            let random_block = terraformer.dimension.getBlock(random_vec);

            if(terraformable_blocks.includes(random_block?.typeId)){
                let id = "minecraft:grass_block"
                //small chance of placing water
                if(Math.round(Math.random() * 40) == 0){
                    if(block.dimension.getBlock({x: random_vec.x + 1, y: random_vec.y, z: random_vec.z}).isLiquidBlocking("Water") && block.dimension.getBlock({x: random_vec.x - 1, y: random_vec.y, z: random_vec.z}).isLiquidBlocking("Water")
                    && block.dimension.getBlock({x: random_vec.x, y: random_vec.y, z: random_vec.z + 1}).isLiquidBlocking("Water") && block.dimension.getBlock({x: random_vec.x, y: random_vec.y, z: random_vec.z - 1}).isLiquidBlocking("Water")) id = "minecraft:flowing_water"
                }

                random_block.setPermutation(BlockPermutation.resolve(id));

                terraformables.splice(random_index, 1);
            }
        }

        if(!(system.currentTick % 50) && grass_blocks.length > 0){ 
            let random_index = Math.round(Math.random() * (grass_blocks.length - 1));
            let random_vec = grass_blocks[random_index];
            let random_block = terraformer.dimension.getBlock(random_vec);
            let sappling = random_block.above();

            
            let flag = false;

            // Attempt to prevent placement too close to other trees
            for (let block_pos of trees)
            {
                if ((sappling.location.x - block_pos.x) ** 2 + (sappling.location.y - block_pos.y) ** 2 + (sappling.location.z - block_pos.z) ** 2 < 71)
                {
                    flag = true;
                    break;
                }
            }

            if(random_block?.typeId == "minecraft:grass_block" && !flag){
                trees.push(sappling.location);
                sappling.setPermutation(BlockPermutation.resolve("minecraft:oak_sapling"));

                grass_blocks.splice(random_index, 1);
            }
        }
        

        let active = (bubble_radius > 1 && energy > 0 && o2 > 30);

        bubble_radius = Math.min(Math.max(bubble_radius, 0), 15) ;


        if(!(system.currentTick % 20)) energy = Math.max(energy - 5, 0);
        
        //entity.setProperty("cosmos:bubble_radius", visible_button ? bubble_radius : 0)
        save_machine_data(terraformer, {energy, bubble_radius, trees});
        /*
        if(ui_opened || !container.getItem(StatusDisplay)){
            let status = (energy <= (data.energy.rate * 2))? "§4Not Enough Power":
            (o2 < 30)? "§4Not Enough Oxygen":
            "§2Active";
 
            const energy_hover = `Energy Storage\n§aEnergy: ${Math.round(energy)} gJ\n§cMax Energy: ${data.energy.capacity} gJ`;
            const oxygen_hover = `Oxygen Storage\n§aOxygen: ${o2}/${data["o2"].capacity}`; 

            container.add_ui_display(OxygenDisplay, oxygen_hover, Math.round((o2 / data["o2"].capacity) * 55))
            container.add_ui_display(EnergyDisplay, energy_hover, Math.round((energy / data.energy.capacity) * 55))
            container.add_ui_display(StatusDisplay, '§rStatus: ' + status)
        }
        if (!container.getItem(ButtonSlot)) {
            dm.set('visible_button', !visible_button)
            container.add_ui_toggle(ButtonSlot, visible_button ? 0 : 1)
        }*/
    }
}; export default data